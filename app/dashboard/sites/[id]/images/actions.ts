"use server";

import { revalidatePath } from "next/cache";

import { getAdapter, type CmsSite } from "@/lib/cms";
import { requireUser } from "@/lib/auth";
import { generateImageTexts } from "@/lib/openai";
import { createAdminClient } from "@/lib/supabase/admin";

export type ImagesResult = {
  ok: boolean;
  error?: string;
  count?: number;
  failed?: number;
};

const refresh = () => revalidatePath("/dashboard/sites", "layout");
const msg = (e: unknown) =>
  e instanceof Error ? e.message : "Unexpected error.";

// Loads the site + its CMS adapter and logs in. Callers must have verified the user.
async function connect(siteId: number) {
  const { supabase } = await requireUser();
  const { data: site, error } = await supabase
    .from("sites")
    .select("id, site_url, username, cms(name)")
    .eq("id", siteId)
    .maybeSingle();
  if (error || !site) throw new Error("Site not found.");
  const cms = Array.isArray(site.cms) ? site.cms[0] : site.cms;
  const adapter = getAdapter(cms?.name ?? "");

  const { data: password, error: pwError } = await createAdminClient().rpc(
    "get_site_password",
    { p_id: siteId },
  );
  if (pwError || !password) throw new Error("Site password is not set.");

  const cmsSite: CmsSite = site;
  const session = await adapter.auth(cmsSite, password);
  return { supabase, adapter, site: cmsSite, session };
}

export async function refetchImages(siteId: number): Promise<ImagesResult> {
  const { user } = await requireUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  try {
    const { supabase, adapter, site, session } = await connect(siteId);
    const fetched = await adapter.getImages(session, site);

    console.log(fetched.filter((f) => f.id === "211"));

    const { data: existing, error: exErr } = await supabase
      .from("images")
      .select("id, cms_asset_id, status, alt_text, title_text, type, error")
      .eq("site_id", siteId);
    if (exErr) throw new Error(exErr.message);
    const byAsset = new Map((existing ?? []).map((r) => [r.cms_asset_id, r]));

    // Rows with unsent generated/edited text keep it; everything else mirrors the CMS.
    const rows = fetched.map((img) => {
      const prev = byAsset.get(img.id);
      const keep = prev && prev.status === "generated";
      // No `id` here: it's an identity column, and mixing undefined/defined ids in one
      // bulk upsert sends explicit NULLs. Conflicts on (site_id, cms_asset_id) resolve existing rows.
      return {
        site_id: siteId,
        cms_asset_id: img.id,
        image_url: img.imageUrl,
        current_alt: img.altText,
        current_title: img.titleText,
        alt_text: keep ? prev.alt_text : img.altText,
        title_text: keep ? prev.title_text : img.titleText,
        error: null,
        status: keep
          ? prev.status
          : prev
            ? prev.status === "pushed"
              ? "pushed"
              : "fetched"
            : "fetched",
        type: img.type,
      };
    });

    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase
        .from("images")
        .upsert(rows.slice(i, i + 500), { onConflict: "site_id,cms_asset_id" });
      if (error) throw new Error(error.message);
    }

    const ids = new Set(fetched.map((f) => f.id));
    const stale = (existing ?? [])
      .map((r) => r.cms_asset_id)
      .filter((id) => !ids.has(id));
    if (stale.length)
      await supabase
        .from("images")
        .delete()
        .eq("site_id", siteId)
        .in("cms_asset_id", stale);

    refresh();
    return { ok: true, count: fetched.length };
  } catch (e) {
    return { ok: false, error: msg(e) };
  }
}

// Generates alt/title for the given image row ids (the client sends small batches).
export async function generateImages(
  siteId: number,
  ids: number[],
): Promise<ImagesResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  if (ids.length === 0 || ids.length > 20)
    return { ok: false, error: "Invalid batch." };
  try {
    const [{ data: images, error }, { data: kws }, { data: site }] =
      await Promise.all([
        supabase
          .from("images")
          .select("id, cms_asset_id, image_url, alt_text, title_text, type")
          .eq("site_id", siteId)
          .in("id", ids),
        supabase
          .from("keywords")
          .select("keyword")
          .eq("site_id", siteId)
          .order("volume", { ascending: false })
          .limit(30),
        supabase
          .from("sites")
          .select("site_url, name")
          .eq("id", siteId)
          .single(),
      ]);
    if (error) throw new Error(error.message);
    if (!images?.length) return { ok: true, count: 0 };

    const results = await generateImageTexts(
      images.map((i) => ({
        id: String(i.id),
        imageUrl: i.image_url,
        altText: i.alt_text,
        titleText: i.title_text,
        type: i.type,
      })),
      (kws ?? []).map((k) => k.keyword),
      site?.site_url ?? "",
      site?.name ?? "",
    );

    let count = 0;
    for (const r of results) {
      if (!images.some((i) => String(i.id) === r.id)) continue;
      const { error: upErr } = await supabase
        .from("images")
        .update({
          alt_text: r.altText.trim(),
          title_text: r.titleText.trim(),
          status: "generated",
          error: null,
        })
        .eq("site_id", siteId)
        .eq("id", Number(r.id));
      if (upErr) throw new Error(upErr.message);
      count++;
    }
    refresh();
    return { ok: true, count, failed: images.length - count };
  } catch (e) {
    return { ok: false, error: msg(e) };
  }
}

export async function saveImage(
  siteId: number,
  id: number,
  altText: string,
  titleText: string,
): Promise<ImagesResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  const { error } = await supabase
    .from("images")
    .update({
      alt_text: altText.trim(),
      title_text: titleText.trim(),
      status: "generated",
      error: null,
    })
    .eq("site_id", siteId)
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}

// Pushes the stored alt/title of the given rows to the CMS (the client sends small batches).
export async function pushImages(
  siteId: number,
  ids: number[],
): Promise<ImagesResult> {
  const { user } = await requireUser();
  if (!user) return { ok: false, error: "You must be signed in." };
  if (ids.length === 0 || ids.length > 50)
    return { ok: false, error: "Invalid batch." };
  try {
    const { supabase, adapter, site, session } = await connect(siteId);
    const { data: images, error } = await supabase
      .from("images")
      .select("id, cms_asset_id, alt_text, title_text, current_title")
      .eq("site_id", siteId)
      .in("id", ids);
    if (error) throw new Error(error.message);

    let count = 0;
    let failed = 0;
    for (const img of images ?? []) {
      try {
        await adapter.updateAltText(session, site, {
          id: img.cms_asset_id,
          altText: img.alt_text,
          titleText: img.current_title ?? img.title_text,
        });
        await supabase
          .from("images")
          .update({ status: "pushed", error: null })
          .eq("id", img.id);
        count++;
      } catch (e) {
        await supabase
          .from("images")
          .update({ status: "error", error: msg(e) })
          .eq("id", img.id);
        failed++;
      }
    }
    refresh();
    return { ok: true, count, failed };
  } catch (e) {
    return { ok: false, error: msg(e) };
  }
}

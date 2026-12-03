"use server";

import { revalidatePath } from "next/cache";

import { fail, success, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";

const refresh = () => {
  revalidatePath("/dashboard", "layout");
};

function isHttpUrl(value: string) {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

export async function saveSite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return fail("You must be signed in.");

  const idRaw = String(formData.get("id") ?? "");
  const cmsId = Number(formData.get("cms_id"));
  const name = String(formData.get("name") ?? "").trim();
  const siteUrl = String(formData.get("site_url") ?? "").trim();
  const authUrl = String(formData.get("auth_url") ?? "").trim();
  const assetsUrl = String(formData.get("assets_url") ?? "").trim();
  const username = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const fieldErrors: Record<string, string> = {};
  if (!Number.isInteger(cmsId) || cmsId <= 0) fieldErrors.cms_id = "Select a CMS.";
  if (!name) fieldErrors.name = "Property name is required.";
  if (!isHttpUrl(siteUrl)) fieldErrors.site_url = "Enter a valid http(s) URL.";
  if (!isHttpUrl(authUrl)) fieldErrors.auth_url = "Enter a valid http(s) URL.";
  if (!isHttpUrl(assetsUrl)) fieldErrors.assets_url = "Enter a valid http(s) URL.";
  if (!username) fieldErrors.username = "Username is required.";
  if (!idRaw && !password) fieldErrors.password = "Password is required.";
  if (Object.keys(fieldErrors).length) return fail("Please fix the errors below.", fieldErrors);

  const { error } = idRaw
    ? await supabase.rpc("update_site", {
        p_id: Number(idRaw),
        p_cms_id: cmsId,
        p_site_url: siteUrl,
        p_auth_url: authUrl,
        p_assets_url: assetsUrl,
        p_username: username,
        p_password: password || null,
        p_name: name,
      })
    : await supabase.rpc("create_site", {
        p_cms_id: cmsId,
        p_site_url: siteUrl,
        p_auth_url: authUrl,
        p_assets_url: assetsUrl,
        p_username: username,
        p_password: password,
        p_name: name,
      });

  if (error) {
    if (error.code === "23503") return fail("Please fix the errors below.", { cms_id: "That CMS no longer exists." });
    return fail(error.message);
  }
  refresh();
  return success();
}

export async function deleteSite(id: number): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return fail("You must be signed in.");

  const { error } = await supabase.from("sites").delete().eq("id", id);
  if (error) return fail(error.message);
  refresh();
  return success();
}

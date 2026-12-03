"use server";

import { revalidatePath } from "next/cache";

import { fail, success, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";

const refresh = () => {
  revalidatePath("/dashboard/sites", "layout");
};

export async function saveKeyword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return fail("You must be signed in.");

  const idRaw = String(formData.get("id") ?? "");
  const siteId = Number(formData.get("site_id"));
  const keyword = String(formData.get("keyword") ?? "").trim();
  const volume = Number(formData.get("volume") || 0);
  const difficulty = Number(formData.get("difficulty") || 0);

  const fieldErrors: Record<string, string> = {};
  if (!keyword) fieldErrors.keyword = "Keyword is required.";
  if (!Number.isInteger(volume) || volume < 0) fieldErrors.volume = "Enter a whole number ≥ 0.";
  if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 100) fieldErrors.difficulty = "Enter a whole number from 0 to 100.";
  if (!Number.isInteger(siteId) || siteId <= 0) return fail("Invalid site.");
  if (Object.keys(fieldErrors).length) return fail("Please fix the errors below.", fieldErrors);

  const { error } = idRaw
    ? await supabase.from("keywords").update({ keyword, volume, difficulty }).eq("id", Number(idRaw)).eq("site_id", siteId)
    : await supabase.from("keywords").insert({ site_id: siteId, keyword, volume, difficulty });

  if (error) {
    if (error.code === "23505") return fail("Please fix the errors below.", { keyword: "This keyword already exists for the site." });
    return fail(error.message);
  }
  refresh();
  return success();
}

export async function deleteKeywords(siteId: number, ids: number[]): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return fail("You must be signed in.");
  if (ids.length === 0) return fail("Nothing selected.");

  const { error } = await supabase.from("keywords").delete().eq("site_id", siteId).in("id", ids);
  if (error) return fail(error.message);
  refresh();
  return success();
}

"use server";

import { revalidatePath } from "next/cache";

import { fail, success, type ActionState } from "@/lib/action-state";
import { requireUser } from "@/lib/auth";

const refresh = () => {
  revalidatePath("/dashboard", "layout");
};

export async function saveCms(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return fail("You must be signed in.");

  const idRaw = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return fail("Please fix the errors below.", { name: "Name is required." });
  if (name.length > 100) return fail("Please fix the errors below.", { name: "Max 100 characters." });

  const { error } = idRaw
    ? await supabase.from("cms").update({ name }).eq("id", Number(idRaw))
    : await supabase.from("cms").insert({ name });

  if (error) return fail(error.message);
  refresh();
  return success();
}

export async function deleteCms(id: number): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  if (!user) return fail("You must be signed in.");

  const { error } = await supabase.from("cms").delete().eq("id", id);
  if (error) {
    // 23503 = foreign_key_violation (sites still reference this CMS)
    if (error.code === "23503") {
      return fail("This CMS still has sites. Delete or reassign them first.");
    }
    return fail(error.message);
  }
  refresh();
  return success();
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/admin";

export async function saveRestaurantSettings(formData: FormData) {
  const { supabase, user } = await requireAdmin();
  const minutes = Number(formData.get("print_timeout_minutes"));
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) redirect("/admin/settings?error=invalid");
  const { error } = await supabase.from("restaurant_settings").upsert({
    id: true, print_timeout_minutes: minutes, updated_at: new Date().toISOString(), updated_by: user.id,
  }, { onConflict: "id" });
  if (error) redirect("/admin/settings?error=save");
  revalidatePath("/admin/settings"); revalidatePath("/admin/orders");
  redirect("/admin/settings?saved=1");
}

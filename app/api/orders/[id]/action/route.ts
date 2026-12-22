import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  const { data: staff } = await supabase.from("staff_users").select("user_id,is_active").eq("user_id", user.id).maybeSingle();
  const { data: admin } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!staff?.is_active && !admin) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
  let body: { action?: string } = {};
  try { body = await request.json(); } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400 }); }
  const result = body.action === "print"
    ? await supabase.rpc("record_order_print", { p_order_id: id })
    : body.action === "IN_PREPARATION" || body.action === "FINISHED"
      ? await supabase.rpc("transition_waiter_order", { p_order_id: id, p_next_status: body.action })
      : null;
  if (!result) return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: result.error.code === "42501" ? 403 : 409 });
  return NextResponse.json({ ok: true });
}

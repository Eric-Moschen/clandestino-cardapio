import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  const { data: staff } = await supabase.from("staff_users").select("user_id,is_active").eq("user_id", user.id).maybeSingle();
  const { data: admin } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!staff?.is_active && !admin) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
  const { data, error } = await supabase.from("orders")
    .select("id,status,notes,subtotal,created_at,printed_at,printed_by,printed_by_name,print_count,preparation_started_at,finished_at,table:restaurant_tables(number,name),waiter:staff_users(display_name),items:order_items(id,product_name,unit_price,prep_time_minutes,quantity,notes,line_total,addons:order_item_addons(addon_name,unit_price,quantity,line_total))")
    .order("created_at", { ascending: false }).limit(250);
  if (error) return NextResponse.json({ error: "Falha ao consultar pedidos." }, { status: 500 });
  const { data: settings } = await supabase.from("restaurant_settings").select("print_timeout_minutes").eq("id", true).maybeSingle();
  return NextResponse.json({ orders: data ?? [], printTimeoutMinutes: settings?.print_timeout_minutes ?? 5 });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Autenticação necessária." }, { status: 401 });
  const { data: staff } = await supabase.from("staff_users").select("user_id,is_active").eq("user_id", user.id).maybeSingle();
  if (!staff?.is_active) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
  const key = request.headers.get("Idempotency-Key");
  if (!key || key.length < 16 || key.length > 128) return NextResponse.json({ error: "Chave de idempotência inválida." }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "JSON inválido." }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  const payload = body as { tableId?: string; draftSessionId?: string; notes?: string; items?: unknown[] };
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const itemsValid = Array.isArray(payload.items) && payload.items.length >= 1 && payload.items.length <= 50 && payload.items.every((item) => {
    if (!item || typeof item !== "object") return false;
    const row = item as { productId?: unknown; quantity?: unknown; notes?: unknown; addons?: unknown };
    return typeof row.productId === "string" && uuid.test(row.productId) && Number.isInteger(row.quantity) && Number(row.quantity) >= 1 && Number(row.quantity) <= 99 && (row.notes === undefined || (typeof row.notes === "string" && row.notes.length <= 500)) && (row.addons === undefined || (Array.isArray(row.addons) && row.addons.length <= 20 && row.addons.every((a) => !!a && typeof a === "object" && typeof (a as { addonId?: unknown }).addonId === "string" && uuid.test((a as { addonId: string }).addonId) && Number.isInteger((a as { quantity?: unknown }).quantity) && Number((a as { quantity: number }).quantity) >= 1 && Number((a as { quantity: number }).quantity) <= 20)));
  });
  if (!payload.tableId || !uuid.test(payload.tableId) || !payload.draftSessionId || !uuid.test(payload.draftSessionId) || !itemsValid || (payload.notes !== undefined && (typeof payload.notes !== "string" || payload.notes.length > 1000))) {
    return NextResponse.json({ error: "Dados do pedido inválidos." }, { status: 400 });
  }
  const { data, error } = await supabase.rpc("create_waiter_order", {
    p_table_id: payload.tableId, p_draft_session_id: payload.draftSessionId,
    p_idempotency_key: key, p_notes: payload.notes ?? "", p_items: payload.items,
  });
  if (error) {
    // Detalhes técnicos ficam apenas nos logs do servidor; não expor SQL ao cliente.
    console.error("[POST /api/orders] create_waiter_order failed", {
      code: error.code,
      message: error.message,
      hint: error.hint,
      details: error.details,
    });
    const status = error.code === "42501" ? 403 : error.code === "23505" ? 409 : error.code === "22023" ? 400 : 500;
    return NextResponse.json({ error: status === 500 ? "Não foi possível criar o pedido." : error.message }, { status });
  }
  return NextResponse.json({ orderId: data }, { status: 201 });
}

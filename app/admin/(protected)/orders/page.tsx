import { requireAdmin } from "@/lib/supabase/admin";
import OrdersBoard from "@/components/orders/orders-board";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const { supabase } = await requireAdmin();
  const [{ data: orders }, { data: settings }] = await Promise.all([
    supabase.from("orders").select("id,status,notes,subtotal,created_at,printed_at,printed_by,printed_by_name,print_count,preparation_started_at,finished_at,table:restaurant_tables(number,name),waiter:staff_users(display_name),items:order_items(id,product_name,unit_price,prep_time_minutes,quantity,notes,line_total,addons:order_item_addons(addon_name,unit_price,quantity,line_total))").order("created_at", { ascending: false }).limit(250),
    supabase.from("restaurant_settings").select("print_timeout_minutes").eq("id", true).maybeSingle(),
  ]);
  return <><div className="pageHeading"><div><p className="eyebrow">SALÃO / COZINHA</p><h1>Pedidos por mesa</h1><p className="muted">Acompanhe impressão, preparo e finalização de cada pedido.</p></div></div>
    <OrdersBoard initialOrders={orders ?? []} printTimeoutMinutes={settings?.print_timeout_minutes ?? 5}/></>;
}

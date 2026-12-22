import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import OrdersBoard from "@/components/orders/orders-board";
export const dynamic="force-dynamic";
export default async function KitchenPage(){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/garcom/login");
 const {data:staff}=await supabase.from("staff_users").select("display_name,is_active,role").eq("user_id",user.id).maybeSingle();
 if(!staff?.is_active||!["KITCHEN","MANAGER"].includes(staff.role))redirect("/garcom?error=unauthorized");
 const [{data:orders},{data:settings}]=await Promise.all([
  supabase.from("orders").select("id,status,notes,subtotal,created_at,printed_at,printed_by,printed_by_name,print_count,preparation_started_at,finished_at,table:restaurant_tables(number,name),waiter:staff_users(display_name),items:order_items(id,product_name,unit_price,prep_time_minutes,quantity,notes,line_total,addons:order_item_addons(addon_name,unit_price,quantity,line_total))").order("created_at",{ascending:false}).limit(250),
  supabase.from("restaurant_settings").select("print_timeout_minutes").eq("id",true).maybeSingle()
 ]);
 return <main className="staffPage"><header className="staffHeader"><div><span className="eyebrow">O CLANDESTINO · COZINHA</span><h1>Pedidos da cozinha</h1><p className="muted">Acompanhe SLA, impressão, preparo e finalização.</p></div></header><OrdersBoard initialOrders={orders??[]} printTimeoutMinutes={settings?.print_timeout_minutes??5}/></main>;
}

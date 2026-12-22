import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOutStaff } from "@/lib/actions/staff-auth";
import EnablePush from "@/components/calls/enable-push";
import StaffCallBoard from "@/components/calls/staff-call-board";
import WaiterOrderDesk from "@/components/orders/waiter-order-desk";
export const dynamic = "force-dynamic";
export default async function StaffPage() {
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/garcom/login");
 const {data:staff}=await supabase.from("staff_users").select("display_name,is_active,role").eq("user_id",user.id).maybeSingle();
 if(!staff?.is_active){await supabase.auth.signOut();redirect("/garcom/login?error=unauthorized")}
 const [{data:products},{data:tables},{data:addons}]=await Promise.all([
  supabase.from("products").select("id,name,price,description,prep_time_minutes,has_waiter_addons,image_path").eq("is_available",true).order("name"),
  supabase.from("restaurant_tables").select("id,number,name").eq("is_active",true).order("number"),
  supabase.from("waiter_product_addons").select("id,product_id,name,price,min_quantity,max_quantity").eq("is_active",true)
 ]);
 return <main className="staffPage"><header className="staffHeader"><div><span className="eyebrow">O CLANDESTINO · ATENDIMENTO</span><h1>Olá, {staff.display_name}</h1><p className="muted">Pedidos, chamados e atendimento das mesas.</p>{staff.role==="KITCHEN"||staff.role==="MANAGER"?<Link className="adminButton secondary" href="/cozinha">Abrir painel da cozinha</Link>:null}</div><form action={signOutStaff}><button className="adminButton secondary" type="submit">Sair</button></form></header>
 {staff.role!=="KITCHEN"&&<WaiterOrderDesk products={products??[]} tables={tables??[]} addons={addons??[]}/>}<EnablePush/><StaffCallBoard user={user}/></main>;
}

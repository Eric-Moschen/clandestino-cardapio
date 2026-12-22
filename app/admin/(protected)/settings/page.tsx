import { requireAdmin } from "@/lib/supabase/admin";
import { saveRestaurantSettings } from "@/lib/actions/restaurant-settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("restaurant_settings").select("print_timeout_minutes").eq("id", true).maybeSingle();
  return <><div className="pageHeading"><div><p className="eyebrow">OPERAÇÃO</p><h1>Configurações gerais</h1><p className="muted">Parâmetros operacionais e SLA de impressão.</p></div></div>
    <section className="adminPanel formSection"><form action={saveRestaurantSettings}>
      <label>Tempo limite para impressão (minutos)<input name="print_timeout_minutes" type="number" min="1" max="120" step="1" defaultValue={data?.print_timeout_minutes ?? 5} required/><small className="fieldHint">Prazo contado a partir da criação do pedido. De 1 a 120 minutos.</small></label>
      <button className="adminButton primary" type="submit">Salvar configurações</button>
    </form></section></>;
}

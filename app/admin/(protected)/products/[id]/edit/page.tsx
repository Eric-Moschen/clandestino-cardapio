import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/admin";
import ProductForm from "@/components/admin/product-form";
import type { Category,Product } from "@/lib/types";
export default async function EditProductPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {supabase}=await requireAdmin();
 const [{data:product},{data:categories},{data:addons}]=await Promise.all([supabase.from("products").select("*").eq("id",id).maybeSingle(),supabase.from("categories").select("id,name,slug,sort_order").order("sort_order").order("name"),supabase.from("waiter_product_addons").select("name,price,is_active,min_quantity,max_quantity").eq("product_id",id).order("created_at")]);
 if(!product)notFound();const waiterAddonsText=(addons??[]).map(a=>a.name+" | "+Number(a.price).toFixed(2)+" | "+(a.is_active?"ativo":"inativo")+" | "+a.min_quantity+" | "+a.max_quantity).join("\n");
 return <><div className="pageHeading"><div><p className="eyebrow">CATÁLOGO / EDIÇÃO</p><h1>Editar produto</h1><p className="muted">Atualize os dados e salve as alterações.</p></div></div><ProductForm product={product as Product} categories={(categories??[]) as Category[]} waiterAddonsText={waiterAddonsText}/></>;
}

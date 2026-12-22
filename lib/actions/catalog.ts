"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/admin";
function text(formData:FormData,key:string){return String(formData.get(key)??"").trim()}
function slugify(value:string){return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}
function priceValue(value:string){const trimmed=value.replace(/\s/g,"");const normalized=trimmed.includes(",")?trimmed.replace(/\./g,"").replace(",","."):trimmed;const n=Number(normalized);return Number.isFinite(n)&&n>=0?n:null}
export async function saveCategory(formData:FormData){
 const {supabase}=await requireAdmin();const id=text(formData,"id"),name=text(formData,"name"),sortOrder=Number.parseInt(text(formData,"sort_order")||"0",10),isActive=formData.get("is_active")==="on";
 if(!name||name.length>80||!Number.isFinite(sortOrder))redirect("/admin/categories?error=invalid");
 const payload={name,slug:slugify(name),sort_order:sortOrder,is_active:isActive};
 const result=id?await supabase.from("categories").update(payload).eq("id",id):await supabase.from("categories").insert(payload);
 if(result.error)redirect("/admin/categories?error="+encodeURIComponent(result.error.code==="23505"?"duplicate":"save"));
 revalidatePath("/");revalidatePath("/admin");revalidatePath("/admin/categories");revalidatePath("/admin/products");redirect("/admin/categories?saved=1");
}
export async function deleteCategory(formData:FormData){
 const {supabase}=await requireAdmin();const id=text(formData,"id");if(!id)redirect("/admin/categories?error=invalid");
 const {error}=await supabase.from("categories").delete().eq("id",id);if(error)redirect("/admin/categories?error="+encodeURIComponent(error.code==="23503"?"in-use":"delete"));
 revalidatePath("/");revalidatePath("/admin/categories");redirect("/admin/categories?saved=deleted");
}
export async function saveProduct(formData:FormData){
 const {supabase}=await requireAdmin();const id=text(formData,"id"),name=text(formData,"name"),categoryId=text(formData,"category_id"),price=priceValue(text(formData,"price"));
 const sortOrder=Number.parseInt(text(formData,"sort_order")||"0",10),prepTime=Number(text(formData,"prep_time_minutes")||15),hasWaiterAddons=formData.get("has_waiter_addons")==="on";
 const parsedAddons=text(formData,"waiter_addons").split("\n").map(line=>line.trim()).filter(Boolean).map(line=>{const [addonName,addonPrice,addonStatus,addonMin,addonMax]=line.split("|").map(part=>part.trim());return{name:addonName,price:priceValue(addonPrice??"0"),isActive:!["false","inativo","off","0"].includes((addonStatus??"ativo").toLowerCase()),minQuantity:addonMin===""||addonMin===undefined?0:Number(addonMin),maxQuantity:addonMax===""||addonMax===undefined?1:Number(addonMax)}});
 if(!name||name.length>120||!categoryId||price===null||!Number.isFinite(sortOrder)||!Number.isInteger(prepTime)||prepTime<1||prepTime>240||parsedAddons.some(a=>!a.name||a.name.length>80||a.price===null||!Number.isInteger(a.minQuantity)||!Number.isInteger(a.maxQuantity)||a.minQuantity<0||a.minQuantity>20||a.maxQuantity<1||a.maxQuantity>20||a.minQuantity>a.maxQuantity)||parsedAddons.length>30||(hasWaiterAddons&&parsedAddons.length===0))redirect("/admin/products?error=invalid");
 const payload={name,category_id:categoryId,price,prep_time_minutes:prepTime,description:text(formData,"description").slice(0,500),ingredients:text(formData,"ingredients").slice(0,1000),details:text(formData,"details").slice(0,2000),image_path:text(formData,"image_path")||null,video_path:text(formData,"video_path")||null,is_available:formData.get("is_available")==="on",sort_order:sortOrder};
 const result=id?await supabase.from("products").update(payload).eq("id",id).select("id").single():await supabase.from("products").insert(payload).select("id").single();
 if(result.error||!result.data)redirect("/admin/products?error=save");
 const {error:addonError}=await supabase.rpc("replace_waiter_product_addons",{p_product_id:result.data.id,p_enabled:hasWaiterAddons,p_addons:parsedAddons.map(a=>({name:a.name,price:a.price,is_active:a.isActive,min_quantity:a.minQuantity,max_quantity:a.maxQuantity}))});
 if(addonError)redirect("/admin/products?error=addons");
 revalidatePath("/");revalidatePath("/cardapio");revalidatePath("/admin");revalidatePath("/admin/products");revalidatePath("/garcom");redirect("/admin/products?saved=1");
}
export async function toggleProductAvailability(formData:FormData){
 const {supabase}=await requireAdmin();const id=text(formData,"id"),next=text(formData,"next")==="true";if(!id)redirect("/admin/products?error=invalid");
 const {error}=await supabase.from("products").update({is_available:next}).eq("id",id);if(error)redirect("/admin/products?error=save");
 revalidatePath("/");revalidatePath("/admin/products");revalidatePath("/garcom");redirect("/admin/products?saved=1");
}
export async function deleteProduct(formData:FormData){
 const {supabase}=await requireAdmin();const id=text(formData,"id");if(!id)redirect("/admin/products?error=invalid");
 const {error}=await supabase.from("products").delete().eq("id",id);if(error)redirect("/admin/products?error=delete");
 revalidatePath("/");revalidatePath("/admin/products");redirect("/admin/products?saved=deleted");
}

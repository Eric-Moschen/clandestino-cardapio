export type Category={id:string;name:string;slug:string;sort_order:number};
export type Product={id:string;category_id:string;name:string;description:string;ingredients:string;details:string;price:number;image_path:string|null;video_path?:string|null;is_available:boolean;sort_order:number;prep_time_minutes:number;has_waiter_addons:boolean;categories?:{name:string;slug:string}|null};

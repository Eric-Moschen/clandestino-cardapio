export type SlaStatus = "green" | "yellow" | "red" | "done";
export function calculateOrderSla(input:{status:string;createdAt:string;printedAt:string|null;prepTimeMinutes:number[];printTimeoutMinutes:number;now?:number}):{elapsedMinutes:number;limitMinutes:number;status:SlaStatus};

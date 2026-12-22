import test from "node:test";
import assert from "node:assert/strict";
import { calculateOrderSla } from "../lib/orders/sla.mjs";
const base={createdAt:"2026-12-22T10:00:00.000Z",printedAt:null,prepTimeMinutes:[12,20],printTimeoutMinutes:10,now:Date.parse("2026-12-22T10:07:00.000Z")};
test("pedido CREATED fica amarelo a 70% do SLA de impressão",()=>assert.equal(calculateOrderSla({...base,status:"CREATED"}).status,"yellow"));
test("pedido CREATED fica vermelho após o prazo",()=>assert.equal(calculateOrderSla({...base,status:"CREATED",now:Date.parse("2026-12-22T10:11:00.000Z")}).status,"red"));
test("pedido impresso usa o maior tempo de preparo a partir da impressão",()=>assert.deepEqual(calculateOrderSla({...base,status:"PRINTED",printedAt:"2026-12-22T10:00:00.000Z",now:Date.parse("2026-12-22T10:14:00.000Z")}),{elapsedMinutes:14,limitMinutes:20,status:"yellow"}));
test("pedido finalizado fica neutro",()=>assert.equal(calculateOrderSla({...base,status:"FINISHED"}).status,"done"));

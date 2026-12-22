export function calculateOrderSla(input) {
  const now = input.now ?? Date.now();
  if (input.status === "FINISHED") return { elapsedMinutes: 0, limitMinutes: 0, status: "done" };
  const printed = Boolean(input.printedAt);
  const start = Date.parse(printed ? input.printedAt : input.createdAt);
  const elapsedMinutes = Math.max(0, (now - start) / 60000);
  const limitMinutes = printed ? Math.max(1, ...input.prepTimeMinutes) : input.printTimeoutMinutes;
  const ratio = elapsedMinutes / Math.max(1, limitMinutes);
  return { elapsedMinutes, limitMinutes, status: ratio > 1 ? "red" : ratio >= 0.7 ? "yellow" : "green" };
}

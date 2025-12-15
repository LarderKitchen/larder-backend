export function calculateOrderTotal(items) {
  let total = 0;
  for (const item of items) {
    total += item.price_cents * item.qty;
  }
  return total;
}

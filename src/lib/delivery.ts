/** Delivery is charged on printed copies only. Softcopies are delivered instantly to the customer's library. */
export const DELIVERY_FEE = 2000;
export const FREE_DELIVERY_FROM = 50000;

/**
 * Delivery charge for an order. The fee and free-delivery threshold come from the store settings
 * (Admin → Settings → Prices and delivery); the constants above are the defaults.
 * A threshold of 0 means delivery is never free.
 */
export function deliveryFee(
  printedSubtotal: number,
  hasPrinted: boolean,
  fee: number = DELIVERY_FEE,
  freeFrom: number = FREE_DELIVERY_FROM,
) {
  if (!hasPrinted) return 0;
  return freeFrom > 0 && printedSubtotal >= freeFrom ? 0 : fee;
}

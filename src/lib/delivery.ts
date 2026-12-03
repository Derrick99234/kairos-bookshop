/** Delivery is charged on printed copies only. Softcopies are delivered instantly to the customer's library. */
export const DELIVERY_FEE = 2000;
export const FREE_DELIVERY_FROM = 50000;

export function deliveryFee(printedSubtotal: number, hasPrinted: boolean) {
  if (!hasPrinted) return 0;
  return printedSubtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
}

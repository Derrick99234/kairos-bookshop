import { prisma } from "./prisma";
import { DELIVERY_FEE, FREE_DELIVERY_FROM } from "./delivery";

/** Settings the shop front needs. Safe to send to any visitor: no keys or passwords. */
export interface PublicStoreSettings {
  usdRate: number;
  deliveryFee: number;
  /** 0 means there is no free-delivery threshold. */
  freeDeliveryFrom: number;
}

const DEFAULT_USD_RATE = 1500;

function num(value: string | undefined, fallback: number) {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value.replace(/,/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export async function getPublicStoreSettings(): Promise<PublicStoreSettings> {
  const rows = await prisma.storeSetting.findMany({
    where: { key: { in: ["usdRate", "deliveryFee", "freeDeliveryFrom"] } },
  });
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const usdRate = num(map.usdRate, DEFAULT_USD_RATE);
  return {
    usdRate: usdRate > 0 ? usdRate : DEFAULT_USD_RATE,
    deliveryFee: num(map.deliveryFee, DELIVERY_FEE),
    freeDeliveryFrom: num(map.freeDeliveryFrom, FREE_DELIVERY_FROM),
  };
}

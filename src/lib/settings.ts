import { prisma } from "./prisma";

/** Settings the shop front needs. Safe to send to any visitor: no keys or passwords. */
export interface PublicStoreSettings {
  usdRate: number;
}

const DEFAULT_USD_RATE = 1500;

export async function getPublicStoreSettings(): Promise<PublicStoreSettings> {
  const row = await prisma.storeSetting.findUnique({ where: { key: "usdRate" } });
  const n = Number(String(row?.value ?? "").replace(/,/g, ""));
  return { usdRate: Number.isFinite(n) && n > 0 ? n : DEFAULT_USD_RATE };
}

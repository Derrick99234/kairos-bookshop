import { getPublicStoreSettings } from "@/lib/settings";
import { ok } from "@/lib/utils";

/** Public: exchange rate and delivery charges the shop front uses. No secrets. */
export async function GET() {
  return ok(await getPublicStoreSettings());
}

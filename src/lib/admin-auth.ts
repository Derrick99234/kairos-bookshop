import { auth } from "./auth";

/** Returns the session when the caller is an admin, otherwise null. */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id || (session.user as { role?: string }).role !== "ADMIN") return null;
  return session;
}

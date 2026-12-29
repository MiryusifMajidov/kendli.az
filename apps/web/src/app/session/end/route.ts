import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSessionOver, serverApi } from "@/lib/server/api";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/server/session";

/**
 * Pages send a session the API refused here. It is checked once more, so that a link to this address
 * cannot sign anyone out, then its cookies are deleted and the login page can be used again.
 */
export async function GET() {
  const over = await serverApi("/me").then(() => false, isSessionOver);
  if (!over) redirect("/kabinet");
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect("/giris");
}

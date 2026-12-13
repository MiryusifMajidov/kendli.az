import { NextResponse } from "next/server";
import { getSession } from "@/lib/server/session";

/** Hands the current access token to same-origin client code that must talk to the API directly (chat socket). */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ code: "auth_required" }, { status: 401 });
  return NextResponse.json({ token: session.accessToken }, { headers: { "cache-control": "no-store" } });
}

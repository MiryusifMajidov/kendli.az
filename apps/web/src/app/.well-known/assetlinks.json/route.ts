import { connection } from "next/server";

/** Lets Android open sifte.az links in the app. The fingerprints are read per request, not at build time. */
export async function GET() {
  await connection();
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((f) => f.trim().toUpperCase()).filter(Boolean);
  if (fingerprints.length === 0) return new Response(null, { status: 404 });
  return Response.json([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "az.sifte.app", sha256_cert_fingerprints: fingerprints },
    },
  ]);
}

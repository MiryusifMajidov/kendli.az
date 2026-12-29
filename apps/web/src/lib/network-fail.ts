import { unstable_rethrow } from "next/navigation";

/** Result of a Server Action call whose request never reached the server. Use as `action(...).catch(networkFail)`. */
export const networkFail = () => ({ ok: false as const, code: "network" });

/** The same for actions that redirect on success: the redirect arrives as an error and must go on to Next.js. */
export function networkFailUnlessRedirect(e: unknown) {
  unstable_rethrow(e);
  return networkFail();
}

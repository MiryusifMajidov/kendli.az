import "server-only";
import { cache } from "react";
import { serverApi } from "./api";

export interface ClientConfig {
  login: { googleClientId: string | null; phone: boolean };
  promotions: boolean;
}

/** What the API offers right now, fetched once per request. When it cannot be reached, nothing optional is shown. */
export const getClientConfig = cache(() =>
  serverApi<ClientConfig>("/config", { auth: false }).catch(
    (): ClientConfig => ({ login: { googleClientId: null, phone: false }, promotions: false }),
  ),
);

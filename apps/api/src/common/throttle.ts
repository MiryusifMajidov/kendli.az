/**
 * Per handler and address, for the public pages anyone can browse signed out. Mobile carriers put many users
 * behind one address, so the app-wide default would lock out whole villages. Everything else keeps the default.
 */
export const PUBLIC_READ_THROTTLE = { default: { limit: 1200, ttl: 60_000 } };

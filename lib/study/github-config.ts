export const clientId = process.env.NEXT_PUBLIC_DIGEST_GITHUB_CLIENT_ID || "";
export const appSlug = process.env.NEXT_PUBLIC_DIGEST_GITHUB_APP_SLUG || "";
export const configured = Boolean(clientId && appSlug);

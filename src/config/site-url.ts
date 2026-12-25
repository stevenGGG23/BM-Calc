/**
 * The one place the site's address comes from. Link previews need it to build full image addresses.
 *
 * Set NEXT_PUBLIC_SITE_URL to the real address, such as https://example.com. On Vercel, leaving it
 * unset uses the project's production address.
 */
export function readSiteUrl(env: Record<string, string | undefined>): URL {
  const address = env.NEXT_PUBLIC_SITE_URL?.trim() || env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (!address) return new URL("http://localhost:3000");
  return new URL(/^https?:\/\//.test(address) ? address : `https://${address}`);
}

export const siteUrl = readSiteUrl({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
});

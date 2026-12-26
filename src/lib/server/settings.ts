import "server-only";

const names = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"] as const;

/** The Supabase project this site is connected to. It comes from environment variables only. See SETUP.md. */
export function supabaseSettings() {
  const [url, publishableKey, secretKey] = names.map((name) => {
    const value = process.env[name]?.trim();
    if (!value) throw new Error(`${name} is not set. SETUP.md says where to find it.`);
    return value;
  });
  return { url, publishableKey, secretKey };
}

export const isSetUp = () => names.every((name) => process.env[name]?.trim());

/** The sign-in cookie. Scripts on the page cannot read it, and other sites cannot send it along with a form. */
export const sessionCookie = (protocol: string | null) => ({
  name: "session",
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  // Only plain http on this computer goes without.
  secure: protocol !== "http",
});

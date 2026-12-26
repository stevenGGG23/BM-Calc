import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Receipts open from the file storage of the Supabase project, and go straight to it.
const storage = URL.canParse(process.env.SUPABASE_URL ?? "") ? ` ${new URL(process.env.SUPABASE_URL!).origin}` : "";

const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js puts small inline scripts in each static page. Development also needs eval.
  // Reading iPhone photos (HEIC) needs WebAssembly.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${storage}`,
  `frame-src 'self'${storage}`,
  "font-src 'self'",
  `connect-src 'self'${storage}${isDev ? " ws: wss:" : ""}`,
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lets a forwarded Codespaces port load the development server.
  allowedDevOrigins: ["*.app.github.dev"],
  // The badge covers the results bar on a phone. Errors still show without it.
  devIndicators: false,

  turbopack: {
    // jsPDF loads these only to print web pages and drawings, which the report does not do.
    resolveAlias: { canvg: "./src/lib/not-used.ts", dompurify: "./src/lib/not-used.ts", html2canvas: "./src/lib/not-used.ts" },
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      {
        // Browsers must always ask for this one. It clears out the copy of the site they used to keep.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      {
        source: "/logo/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;

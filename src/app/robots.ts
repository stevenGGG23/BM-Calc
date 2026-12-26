import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // Link previews may read the sign-in page. Search engines are told on the page itself not to list it.
  return { rules: { userAgent: "*", allow: "/" } };
}

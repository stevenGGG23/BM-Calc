import type { MetadataRoute } from "next";
import { calculators } from "@/config/calculators";
import { siteUrl } from "@/config/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  return calculators.map(({ path }) => ({ url: new URL(path, siteUrl).href }));
}

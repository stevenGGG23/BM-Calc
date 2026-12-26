import type { Metadata } from "next";
import { brand } from "@/config/brand";

/** The picture made by src/app/opengraph-image.tsx. Next.js only adds it to the home page by itself. */
const preview = { url: "/opengraph-image", width: 1200, height: 630, type: "image/png", alt: `${brand.name} house flip calculators` };

/** The title, description and link preview for one page. Always fixed text: typed numbers never leave the browser. */
export function pageMetadata({ title, description, path }: { title: string; description: string; path?: string }): Metadata {
  const fullTitle = `${title} | ${brand.name}`;
  return {
    title: fullTitle,
    description,
    alternates: path ? { canonical: path } : undefined,
    openGraph: {
      type: "website",
      siteName: brand.name,
      locale: "en_US",
      title: fullTitle,
      description,
      url: path,
      images: [preview],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [preview] },
  };
}

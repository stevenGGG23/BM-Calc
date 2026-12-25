import type { Metadata } from "next";
import { brand } from "@/config/brand";

const previewImage = {
  url: "/og-v2.png",
  width: 1200,
  height: 630,
  alt: `${brand.name}. House flip profit, cash and max offer.`,
};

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
      images: [previewImage],
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [previewImage] },
  };
}

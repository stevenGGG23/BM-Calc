import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { brand } from "@/config/brand";
import { siteUrl } from "@/config/site-url";
import { pageMetadata } from "@/lib/metadata";
import "./globals.css";
import "./calculators.css";
import "./people.css";
import "./expenses.css";
import "./progress.css";

const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  ...pageMetadata({ title: "House flip calculators", description: brand.description }),
  metadataBase: siteUrl,
  applicationName: brand.name,
  appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "default" },
  formatDetection: { telephone: false, address: false, email: false },
  // Only students use the site, so search engines have nothing to list.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: brand.colors.white,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Browser extensions such as LanguageTool and Grammarly add attributes to these two tags before the page
  // loads. suppressHydrationWarning covers only the tag it is on, so real mismatches still get reported.
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <nav aria-label="Skip navigation">
          <a className="skip-link" href="#main">
            Skip to main content
          </a>
        </nav>
        {children}
      </body>
    </html>
  );
}

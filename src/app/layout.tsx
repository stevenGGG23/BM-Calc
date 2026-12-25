import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { AppStatus } from "@/components/app-status";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { brand } from "@/config/brand";
import { siteUrl } from "@/config/site-url";
import { pageMetadata } from "@/lib/metadata";
import { SAVED_AS } from "@/lib/storage";
import "./globals.css";
import "./calculators.css";

const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", display: "swap" });

export const metadata: Metadata = {
  ...pageMetadata({ title: "House flip calculators", description: brand.description }),
  metadataBase: siteUrl,
  applicationName: brand.name,
  appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "default" },
  formatDetection: { telephone: false, address: false, email: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: brand.colors.white,
};

/**
 * Pages are sent out blank, then filled with the numbers saved in this browser. This runs before the first
 * paint and marks browsers that have some, so the blank fields never flash up in between.
 */
const markReturningVisitor = `try{if(sessionStorage["${SAVED_AS}"]||localStorage["${SAVED_AS}"])document.documentElement.dataset.saved=""}catch{}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Browser extensions such as LanguageTool and Grammarly add attributes to these two tags before the page
  // loads. suppressHydrationWarning covers only the tag it is on, so real mismatches still get reported.
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: markReturningVisitor }} />
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        <SiteHeader />
        <AppStatus />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}

import Link from "next/link";
import { brand } from "@/config/brand";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Page not found",
  description: `This page is not on the ${brand.name} site. The house flip calculators are one tap away.`,
});

export default function NotFound() {
  return (
    <div className="shell message-page">
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files gain nothing from next/image */}
      <img src={brand.logo.mark} alt="" width={72} height={72} />
      <h1>This page does not exist</h1>
      <p>The address may be mistyped, or the page may have moved. Your numbers are safe.</p>
      <div className="button-row">
        <Link href="/" className="button button-main">
          Open the flip calculator
        </Link>
        <Link href="/rehab" className="button">
          Rehab estimator
        </Link>
        <Link href="/cash-to-close" className="button">
          Cash to close
        </Link>
      </div>
    </div>
  );
}

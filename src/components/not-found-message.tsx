import Link from "next/link";
import { brand } from "@/config/brand";

export function NotFoundMessage() {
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
        <Link href="/houses" className="button">
          All houses
        </Link>
      </div>
    </div>
  );
}

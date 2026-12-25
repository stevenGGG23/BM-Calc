import { OutOfPocketCalculator } from "@/components/out-of-pocket-calculator";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Out-of-pocket calculator",
  description:
    "Free out-of-pocket calculator for house flips. See exactly how much of your own cash a hard-money deal takes: down payment, points, interest, and rehab gap.",
  path: "/out-of-pocket",
});

export default function OutOfPocketPage() {
  return <OutOfPocketCalculator />;
}

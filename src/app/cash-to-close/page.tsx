import { CashCalculator } from "@/components/cash-calculator";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Cash to close calculator",
  description:
    "Free cash to close calculator for house flips. See the down payment, points and closing costs due on closing day, and what comes after.",
  path: "/cash-to-close",
});

export default function CashToClosePage() {
  return <CashCalculator />;
}

import { CalculatorPage } from "@/components/calculator-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Rehab estimator",
  description:
    "Rehab cost estimator. Add up the repairs room by room, set a cushion for surprises, and send the total to the flip calculator.",
  path: "/rehab",
});

export default CalculatorPage;

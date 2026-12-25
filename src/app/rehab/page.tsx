import { RehabCalculator } from "@/components/rehab-calculator";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Rehab estimator",
  description:
    "Free rehab cost estimator. Add up the repairs room by room, set a cushion for surprises, and send the total to the flip calculator.",
  path: "/rehab",
});

export default function RehabPage() {
  return <RehabCalculator />;
}

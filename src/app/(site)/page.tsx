import { CalculatorPage } from "@/components/calculator-page";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "House flip calculator",
  description:
    "House flip calculator. Type in the price, rehab and loan to see your profit, your cash needed and the most you should pay.",
  path: "/",
});

export default CalculatorPage;

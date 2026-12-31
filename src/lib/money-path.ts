import type { FlipResult } from "./calc";

/** The flip from start to finish: who pays for each step, and where the sale price goes. The PDF draws it as a map. */
export interface MoneyPath {
  lender: { buying: number; rehab: number };
  you: { buying: number; rehab: number; holding: number };
  sale: { sellingCosts: number; loanPaidBack: number; cashBack: number; profit: number };
  /** Only when the sale price does not even cover the selling costs and the loan. */
  owedAtSale: number;
}

export function moneyPath(result: FlipResult): MoneyPath {
  const { cashNeeded, profit } = result;
  // A loss comes out of the cash you put in first, and out of your pocket after that.
  const cashLeft = cashNeeded + Math.min(0, profit);
  return {
    lender: { buying: result.purchaseLoan, rehab: result.rehabLoan },
    you: {
      buying: result.cashAtClosing,
      rehab: result.rehabNotCovered + result.drawFees,
      // holding uses total holding minus the insurance prepaid at closing (already in buying), plus extension fee
      holding: result.interest + result.holding - result.insuranceAtClosing + result.preSale + result.extensionFee,
    },
    sale: {
      // Staging and marketing are paid before the sale, so they are part of holding the house.
      sellingCosts: result.selling - result.preSale,
      loanPaidBack: result.loan,
      cashBack: Math.max(0, cashLeft),
      profit,
    },
    owedAtSale: Math.max(0, -cashLeft),
  };
}

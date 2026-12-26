import type { Receipt } from "./expenses";
import { receiptAddress } from "./receipt-files";

export async function fetchReceipt({ id }: Pick<Receipt, "id">): Promise<Uint8Array> {
  const response = await fetch(receiptAddress(id));
  if (!response.ok) throw new Error("A receipt could not be reached.");
  return new Uint8Array(await response.arrayBuffer());
}

import { forPerson } from "@/lib/server/api";
import { finishReceipt, startReceipt } from "@/lib/server/expenses";

/** First asks where a file may go, and after it was sent, puts it on the bill. */
export const POST = forPerson(["ready"], async ({ body }) => startReceipt(body));
export const PUT = forPerson(["ready"], async ({ body }) => finishReceipt(body));

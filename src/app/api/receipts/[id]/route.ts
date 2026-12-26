import { forPerson, id, Problem } from "@/lib/server/api";
import { receiptLink } from "@/lib/server/expenses";

/** The only address of a receipt. It checks who is asking every time, and then sends them to a link that lasts a minute. */
export const GET = forPerson(["ready"], async ({ request, ...input }) => {
  const link = await receiptLink(id(input.id), new URL(request.url).searchParams.has("download"));
  if (!link) throw new Problem("That receipt is not in your list.", 404);
  return new Response(null, { status: 302, headers: { Location: link, "Cache-Control": "private, no-store" } });
});

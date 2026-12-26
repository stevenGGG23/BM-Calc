import { timingSafeEqual } from "node:crypto";
import { cleanUp } from "@/lib/server/cleanup";

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/** Vercel calls this once a day with CRON_SECRET. vercel.json has the time. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const [sent, wanted] = [request.headers.get("authorization") ?? "", `Bearer ${secret}`].map((value) => Buffer.from(value));
  if (!secret || sent.length !== wanted.length || !timingSafeEqual(sent, wanted)) return reply({ problem: "Not allowed." }, 401);
  try {
    return reply(await cleanUp());
  } catch (error) {
    console.error("Cleanup failed:", error instanceof Error ? error.message : "unknown error");
    return reply({ problem: "The cleanup did not finish. It tries again tomorrow." }, 500);
  }
}

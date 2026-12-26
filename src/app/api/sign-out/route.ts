import { forAnyone } from "@/lib/server/api";
import { asPerson } from "@/lib/server/supabase";

export const POST = forAnyone(async () => {
  await (await asPerson()).auth.signOut({ scope: "local" });
});

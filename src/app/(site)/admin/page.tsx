import { AdminPanel } from "@/components/admin-panel";
import type { AdminOverview } from "@/lib/admin";
import { pageMetadata } from "@/lib/metadata";
import { run } from "@/lib/server/api";
import { requireAdmin } from "@/lib/server/session";
import { asPerson } from "@/lib/server/supabase";

export const metadata = pageMetadata({ title: "Admin", description: "Companies, people, storage and a log of every change. For admins only.", path: "/admin" });

export default async function AdminPage() {
  const admin = await requireAdmin();
  const db = await asPerson();
  const [overview, log] = await Promise.all([run(db.rpc("admin_overview")), run(db.rpc("admin_read_log"))]);
  return <AdminPanel me={admin.id} overview={overview as unknown as AdminOverview} firstLog={log} />;
}

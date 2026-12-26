import "server-only";
import { run } from "./api";
import { asSite } from "./supabase";

const BUCKET = "receipts";

/** Removes a company's files a thousand at a time, until none are left. */
async function removeFiles(company: string): Promise<number> {
  const site = asSite();
  let removed = 0;
  for (;;) {
    const files = await run(site.rpc("cleanup_list_files", { company }));
    if (files.length === 0) return removed;
    const { data, error } = await site.storage.from(BUCKET).remove(files.map(({ path }) => path));
    if (error) throw new Error(error.message);
    if (data.length === 0) throw new Error("Files were listed but could not be removed.");
    removed += data.length;
  }
}

/** Permanently deletes whatever was deleted more than 30 days ago. Files go first, so none can be left behind. */
export async function cleanUp() {
  const site = asSite();
  const companies = await run(site.rpc("cleanup_list_companies"));
  let files = 0;
  for (const { id } of companies) {
    files += await removeFiles(id);
    await run(site.rpc("cleanup_company", { company: id }));
  }
  return { companies: companies.length, files, ...((await run(site.rpc("cleanup_rest"))) as object) };
}

import "server-only";
import { run } from "./api";
import { removeFiles } from "./expenses";
import { asSite } from "./supabase";

/** Keeps asking for the next files to remove until there are none. */
async function removeAll(next: () => Promise<{ path: string }[]>): Promise<number> {
  let removed = 0;
  let last = "";
  for (;;) {
    const paths = (await next()).map(({ path }) => path);
    if (paths.length === 0) return removed;
    if (paths[0] === last) throw new Error("Files were listed but could not be removed.");
    last = paths[0];
    removed += await removeFiles(paths);
  }
}

/** Permanently deletes whatever is past its time, and then every file that belongs to nothing. */
export async function cleanUp() {
  const site = asSite();
  const companies = await run(site.rpc("cleanup_list_companies"));
  let files = 0;
  for (const { id } of companies) {
    // Files first: a company that is gone can no longer say which ones were its own.
    files += await removeAll(() => run(site.rpc("cleanup_list_files", { company: id })));
    await run(site.rpc("cleanup_company", { company: id }));
  }
  files += await removeFiles((await run(site.rpc("purge_expenses", { older_than: "1 hour" }))).map(({ path }) => path));
  const rest = (await run(site.rpc("cleanup_rest"))) as object;
  files += await removeAll(() => run(site.rpc("cleanup_list_loose_files")));
  return { companies: companies.length, files, ...rest };
}

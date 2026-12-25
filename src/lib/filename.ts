/** Make a file-safe name from the deal address and today's date. */
export function reportFilename(address: string, ext: string): string {
  const date = new Date().toISOString().slice(0, 10);
  const slug = address
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  const base = slug ? `${slug}-${date}` : `house-flip-${date}`;
  return `${base}.${ext}`;
}

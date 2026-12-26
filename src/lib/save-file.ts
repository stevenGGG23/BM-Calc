/** Hands a finished file to the browser's downloads. */
export function saveFile(content: BlobPart, type: string, name: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Safari still reads the address for a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

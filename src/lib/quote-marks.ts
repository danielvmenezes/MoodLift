/**
 * Every quote is shown the same way: wrapped in “ ”. Verse keeps the poem's own
 * line breaks (rendered with `white-space: pre-line`); prose runs on as one
 * paragraph. Double quotes inside the text become single ones so a line of
 * dialogue never opens with ““.
 */
export function quoted(text: string, form: "prose" | "verse"): string {
  const body = form === "verse" ? text : text.replace(/\s*\n\s*/g, " ");
  return `“${body.replace(/“/g, "‘").replace(/”/g, "’")}”`;
}

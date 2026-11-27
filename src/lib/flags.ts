/** True for the plain European flag ("eu") and its variants ("eu-ucl", "eu-uel", "eu-uecl"). */
export function isEuropeanFlag(code: string | undefined): boolean {
  if (code === undefined) return false;
  return code === "eu" || code.startsWith("eu-");
}

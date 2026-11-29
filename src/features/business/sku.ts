/**
 * Automatic item references (SKU) — pure module, shared by the form (preview) and the server
 * action (assignment). Format: PREFIX-0001, where PREFIX comes from the category name
 * (accents removed, Latin letters only): first 3 letters of the first word + the initial of the
 * next meaningful word ("Papeterie" → PAP, "Fournitures scolaires" → FOUS, "T-shirts" → TSH).
 * Without a usable category name (none, or not in Latin script) the item type gives the prefix.
 * The number is the next free one for that prefix; references never change once assigned.
 */
export type ItemTypeKey = "product" | "material" | "service";

const TYPE_PREFIX: Record<ItemTypeKey, string> = { product: "PRD", material: "MAT", service: "SRV" };
const STOP_WORDS = new Set(["DE", "DU", "DES", "D", "ET", "LA", "LE", "LES", "L", "EN", "A", "AU", "AUX", "THE", "OF", "AND", "FOR"]);
export const SKU_DIGITS = 4;

export function skuPrefix(categoryName: string | null | undefined, itemType: ItemTypeKey): string {
  const words = (categoryName ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]+/g, " ")
    .trim()
    .split(" ")
    .filter((w) => w && !STOP_WORDS.has(w));
  if (words.length === 0) return TYPE_PREFIX[itemType];
  // "T-shirts" splits into T + SHIRTS: join one-letter fragments with the next word.
  const first = words[0].length === 1 && words[1] ? words[0] + words[1] : words[0];
  const rest = words[0].length === 1 && words[1] ? words.slice(2) : words.slice(1);
  const head = first.slice(0, 3);
  if (head.length < 2) return TYPE_PREFIX[itemType];
  return rest[0] ? head + rest[0][0] : head;
}

export function formatSku(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(SKU_DIGITS, "0")}`;
}

/** Next reference for a prefix, given the references already used (any case). */
export function nextSku(prefix: string, existing: Array<string | null>): string {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, "i");
  const max = existing.reduce((m, sku) => {
    const match = sku ? pattern.exec(sku) : null;
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return formatSku(prefix, max + 1);
}

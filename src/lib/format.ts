/** "Dec 14, 2026" from a stored timestamp, in the date it was recorded (not shifted by time zone). */
export function formatDate(timestamp: string): string {
  const [y, m, d] = timestamp.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return timestamp;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Text box value → number or null (keeps decimals). */
export function parseNum(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export const numText = (n: number | null) => (n == null ? "" : String(n));

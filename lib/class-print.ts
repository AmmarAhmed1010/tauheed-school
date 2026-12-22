export function rollOrder(a: { id: string; roll?: string }, b: { id: string; roll?: string }) {
  return (a.roll || "").localeCompare(b.roll || "", "en", { numeric: true }) || a.id.localeCompare(b.id);
}
export function voucherPages<T>(items: T[]): [T, T | undefined][] {
  const pages: [T, T | undefined][] = [];
  for (let i = 0; i < items.length; i += 2) pages.push([items[i], items[i + 1]]);
  return pages;
}
export function reportOverflows(box: { scrollHeight: number; clientHeight: number; scrollWidth: number; clientWidth: number }) {
  return box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1;
}

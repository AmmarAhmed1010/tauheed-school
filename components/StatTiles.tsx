import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type StatTile = { label: string; value: ReactNode; icon?: LucideIcon; tone?: "good" | "warn" | "alert"; note?: string };

// The row of headline numbers at the top of a page.
export function StatTiles({ items, label = "Summary" }: { items: StatTile[]; label?: string }) {
  return <section className="stat-tiles" aria-label={label}>
    {items.map(item => <article key={item.label} className={item.tone ? "stat-tile tone-" + item.tone : "stat-tile"}>
      {item.icon && <span className="stat-tile-icon" aria-hidden="true"><item.icon size={22} /></span>}
      <div><strong>{item.value}</strong><span>{item.label}</span>{item.note && <small>{item.note}</small>}</div>
    </article>)}
  </section>;
}

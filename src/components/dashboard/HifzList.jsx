import { Link } from "@tanstack/react-router";
import { bn } from "@/lib/bn";

export default function HifzList({ items = [] }) {
  return (
    <section className="card-soft flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <h2 className="font-display text-lg text-foreground">হিফজ অগ্রগতি</h2>
        <Link to="/hifz" className="text-xs font-medium text-primary hover:underline">
          সব দেখুন
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm text-muted-foreground">এখনো কোনো হিফজ রেকর্ড নেই।</p>
          <Link
            to="/hifz/entry"
            className="mt-3 inline-flex items-center rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
          >
            হিফজ এন্ট্রি করুন
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => (
            <li key={item.id} className="px-4 py-3 sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-medium text-foreground">{item.studentName}</p>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {bn(item.para_number)}/{bn(30)} পাড়া
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {item.surah_name || "সূরা উল্লেখ নেই"}
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className={
                    item.status === "memorized"
                      ? "h-full rounded-full bg-primary"
                      : "h-full rounded-full bg-amber-500"
                  }
                  style={{ width: `${Math.min(100, (item.para_number / 30) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
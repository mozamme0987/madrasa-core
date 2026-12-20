import { Link } from "@tanstack/react-router";
import { bnCurrency, bnMonth } from "@/lib/bn";

export default function FeeList({ items = [] }) {
  return (
    <section className="card-soft flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <h2 className="font-display text-lg text-foreground">সাম্প্রতিক ফি</h2>
        <Link to="/fees" className="text-xs font-medium text-primary hover:underline">
          সব দেখুন
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm text-muted-foreground">এখনো কোনো ফি রেকর্ড নেই।</p>
          <Link
            to="/fees/entry"
            className="mt-3 inline-flex items-center rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-primary/10"
          >
            ফি এন্ট্রি করুন
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{item.studentName}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {item.categoryName} · {bnMonth(item.month)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {bnCurrency(item.amount)}
                </span>
                <span
                  className={
                    item.status === "paid"
                      ? "rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700"
                      : "rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700"
                  }
                >
                  {item.status === "paid" ? "পরিশোধিত" : "বাকি"}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
import { FORMS, HUES, type Order, orderShape, orderText } from "../game/orders";
import { handlePath } from "../game/mesh";
import type { Snap } from "../game/studio";
import { N } from "../game/shape";
import { type ShelfPot, SHELF_MAX } from "../game/store";
import { GLAZES } from "../game/catalog";
import { Btn, Coins, Face, Sheet, Stars } from "./bits";

/** The outline of the pot they're after, filled with the colour they'd like. */
export function Outline({ order, className }: { order: Order; className?: string }) {
  const s = orderShape(order);
  const pts: string[] = [];
  for (let i = 0; i < N; i += 2) pts.push(`${s.r[i]!.toFixed(2)},${(-(i / (N - 1)) * s.h).toFixed(2)}`);
  for (let i = N - 2; i >= 0; i -= 2) pts.push(`${(-s.r[i]!).toFixed(2)},${(-(i / (N - 1)) * s.h).toFixed(2)}`);
  const hue = GLAZES[HUES[order.hue]!.glazes[0]!]!.hex;
  const handle = s.handles ? handlePath(s) : [];
  return (
    <svg viewBox="-1.6 -2.75 3.2 2.85" aria-hidden="true" className={className}>
      {Array.from({ length: s.handles }, (_, n) => (
        <polyline key={n} points={handle.map((p) => `${(n ? -p.x : p.x).toFixed(2)},${(-p.y).toFixed(2)}`).join(" ")} fill="none" stroke={hue} strokeWidth="0.13" />
      ))}
      <polygon points={pts.join(" ")} fill={hue} stroke="var(--muted)" strokeWidth="0.03" />
    </svg>
  );
}

export function OrdersSheet({ snap, onTake, onSwap, onClose }: { snap: Snap; onTake: (o: Order | null) => void; onSwap: (id: string) => void; onClose: () => void }) {
  return (
    <Sheet title="Orders" note="Pick one, or just play" onClose={onClose}>
      <ul className="mx-auto grid max-w-4xl gap-3 landscape:grid-cols-2">
        {snap.orders.map((o) => {
          const mine = snap.order?.id === o.id;
          return (
            <li key={o.id} className={`flex flex-col gap-2 rounded-2xl border bg-panel p-3 ${mine ? "border-accent" : "border-line"}`}>
              <div className="flex items-center gap-3">
                <Face seed={o.face} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-bold">
                    {o.who}
                    {o.daily && <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-paper">Pot of the day</span>}
                  </p>
                  <p className="text-sm">{orderText(o)}</p>
                </div>
                <Outline order={o} className="h-16 w-16 shrink-0" />
              </div>
              <div className="flex items-center gap-2">
                <Coins n={o.pay} className="flex-1" />
                {!o.daily && !mine && (
                  <Btn aria-label={`Swap ${o.who}'s order for another`} onClick={() => onSwap(o.id)}>
                    Swap
                  </Btn>
                )}
                {mine ? (
                  <Btn onClick={() => onTake(null)}>Put it back</Btn>
                ) : (
                  <Btn look="main" className="px-5" onClick={() => onTake(o)}>
                    Make a {FORMS[o.form]!.name}
                  </Btn>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

export function ShelfSheet({ snap, onView, onClose }: { snap: Snap; onView: (p: ShelfPot) => void; onClose: () => void }) {
  const n = snap.shelf.length;
  return (
    <Sheet title="Your shelf" note={n ? `${n} of ${SHELF_MAX}` : ""} onClose={onClose}>
      {n === 0 ? (
        <p className="mx-auto max-w-xs py-12 text-center text-muted">Finished pots live here. Make your first one and give it a name.</p>
      ) : (
        <ul className="mx-auto grid max-w-5xl grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-4 lg:grid-cols-6">
          {snap.shelf.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onView(p)} className="block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-accent">
                {p.thumb ? (
                  <img src={p.thumb} alt="" className="aspect-[5/6] w-full rounded-t-xl object-cover" draggable={false} />
                ) : (
                  <span className="block aspect-[5/6] w-full rounded-t-xl bg-panel" />
                )}
                <span className="block border-t-4 border-accent px-1 pt-1">
                  <span className="block truncate text-sm font-semibold">{p.name}</span>
                  {p.stars === undefined ? <span className="block text-xs text-muted">Just for fun</span> : <Stars n={p.stars} className="h-4 w-4" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

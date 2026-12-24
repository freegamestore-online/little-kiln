import { type ReactNode, useEffect, useRef, useState, type WheelEvent } from "react";
import { BANDS, CLAYS, FINISHES, GLAZES, type Motif, STAMPS } from "../game/catalog";
import { extraWords, FORMS, HUES } from "../game/orders";
import { priceOf, type Kind, type ShelfPot } from "../game/store";
import { type PaintTool, type ShapeTool, type Snap, type Studio, SWEET } from "../game/studio";
import { Btn, Coins, Icon, type IconName, Stars } from "./bits";

export interface Offer {
  kind: Kind;
  i: number;
  name: string;
}

interface P {
  studio: Studio;
  snap: Snap;
}
type WithOffer = P & { onOffer: (o: Offer) => void };

const ROW = "flex w-full items-center gap-1";
const TALL = "[@media(min-height:600px)_and_(orientation:landscape)]:flex-wrap";

/** A row that slides sideways on a phone and wraps where there's room. */
function Strip({ children, label }: { children: ReactNode; label: string }) {
  const slide = (e: WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
  };
  return (
    <div role="group" aria-label={label} onWheel={slide} className={`flex min-w-0 flex-1 touch-pan-x gap-1 overflow-x-auto overscroll-contain [scrollbar-width:none] ${TALL}`}>
      {children}
    </div>
  );
}

function Swatch({ hex, name, on, locked, onClick }: { hex: string | null; name: string; on: boolean; locked: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={locked ? `${name}, locked` : name}
      aria-pressed={on}
      title={name}
      onClick={onClick}
      className={`relative grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border-2 p-[3px] focus-visible:outline-2 focus-visible:outline-accent ${on ? "border-ink" : "border-transparent"}`}
    >
      <svg viewBox="0 0 34 34" aria-hidden="true" className="h-full w-full">
        <circle cx="17" cy="17" r="16" fill={hex ?? "none"} stroke="var(--muted)" strokeOpacity="0.6" strokeDasharray={hex ? undefined : "3 3"} />
        {!hex && <path d="M8 26 26 8" stroke="var(--danger)" strokeWidth="2.5" />}
      </svg>
      {locked && (
        <span className="absolute bottom-0 right-0 grid h-[18px] w-[18px] place-items-center rounded-full bg-paper text-ink">
          <Icon name="lock" className="h-3 w-3" />
        </span>
      )}
    </button>
  );
}

function MotifIcon({ motif, wide }: { motif: Motif; wide?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const ink = getComputedStyle(c).color;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = ink;
    g.strokeStyle = ink;
    if (wide) {
      const k = 44;
      const reps = Math.ceil(c.width / (k * wide)) + 1;
      for (let i = 0; i < reps; i++) {
        g.setTransform(k, 0, 0, k, i * k * wide, c.height / 2);
        motif.draw(g);
      }
    } else {
      g.setTransform(56, 0, 0, 56, c.width / 2, c.height / 2);
      motif.draw(g);
    }
  });
  return <canvas ref={ref} width={wide ? 96 : 64} height={64} aria-hidden="true" className={wide ? "h-8 w-12" : "h-8 w-8"} />;
}

function Seg<T extends string>({ items, value, onPick }: { items: { id: T; label: string; icon?: IconName }[]; value: T; onPick: (v: T) => void }) {
  return (
    <div role="group" className="flex min-w-0 flex-1 gap-1">
      {items.map((t) => (
        <Btn key={t.id} on={t.id === value} onClick={() => onPick(t.id)} className={`min-w-0 flex-1 !px-0.5 ${t.icon ? "flex-col !gap-0 !text-[11px]" : ""}`}>
          {t.icon && <Icon name={t.icon} />}
          {t.label}
        </Btn>
      ))}
    </div>
  );
}

const SHAPERS: { id: ShapeTool; label: string }[] = [
  { id: "hands", label: "Hands" },
  { id: "finger", label: "Finger" },
  { id: "sponge", label: "Sponge" },
];

export function ShapePanel({ studio, snap, onOffer }: WithOffer) {
  return (
    <>
      <div className={ROW}>
        <Seg items={SHAPERS} value={snap.shapeTool} onPick={(t) => studio.setShapeTool(t)} />
      </div>
      <div className={ROW}>
        {CLAYS.map((c, i) => {
          const locked = !studio.owns("clay", i);
          return (
            <Swatch key={c.name} hex={c.swatch} name={c.name} on={snap.clay === i} locked={locked}
              onClick={() => (locked ? onOffer({ kind: "clay", i, name: `${c.name} clay` }) : studio.setClay(i))} />
          );
        })}
        <span className="min-w-0 flex-1 truncate pl-1 text-sm text-muted landscape:hidden">{CLAYS[snap.clay]?.name}</span>
      </div>
      <div className={ROW}>
        <Btn aria-label="Undo" disabled={!snap.canUndo} onClick={() => studio.undo()}>
          <Icon name="undo" />
        </Btn>
        <Btn className="flex-1" disabled={!snap.touched} onClick={() => studio.newClay()}>
          Fresh clay
        </Btn>
        <Btn className="flex-1 !px-1" onClick={() => studio.cycleHandles()}>
          Handles: {snap.handles}
        </Btn>
      </div>
      <div className={ROW}>
        <Btn look="main" className="flex-1" disabled={!snap.touched} onClick={() => studio.fireKiln()}>
          Fire it in the kiln
        </Btn>
      </div>
    </>
  );
}

export function KilnPanel({ studio, snap }: P) {
  const needle = useRef<SVGGElement>(null);
  useEffect(() => {
    studio.onGauge = (h) => needle.current?.setAttribute("transform", `translate(${(h * 300).toFixed(1)} 0)`);
    return () => {
      studio.onGauge = null;
    };
  }, [studio]);
  const open = snap.phase === "kiln";
  const word = snap.fire === 0 ? "Perfect firing!" : snap.fire < 0 ? "A little cool, so it's paler." : "A little hot, so it's darker.";
  return (
    <>
      <p className="font-display text-lg font-semibold" aria-live="polite">{open ? "The kiln is heating up" : word}</p>
      <svg viewBox="-10 -4 320 44" className="w-full max-w-md" role="img" aria-label="Kiln heat">
        <defs>
          <linearGradient id="lk-heat">
            <stop offset="0" stopColor="#6b4a3c" />
            <stop offset="0.6" stopColor="#d2592a" />
            <stop offset="1" stopColor="#ffd98a" />
          </linearGradient>
        </defs>
        <rect x="0" y="10" width="300" height="16" rx="8" fill="url(#lk-heat)" />
        <rect x={SWEET[0] * 300} y="6" width={(SWEET[1] - SWEET[0]) * 300} height="24" rx="6" fill="none" stroke="var(--success)" strokeWidth="5" />
        <g ref={needle}>
          <path d="M0 38V0" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />
        </g>
      </svg>
      <Btn look="main" className="!h-14 w-full text-base" disabled={!open} onClick={() => studio.openKiln()}>
        {open ? "Open the kiln" : "Cooling down"}
      </Btn>
    </>
  );
}

const PAINTERS: { id: PaintTool; label: string; icon: IconName }[] = [
  { id: "brush", label: "Brush", icon: "brush" },
  { id: "dip", label: "Dip", icon: "dip" },
  { id: "band", label: "Bands", icon: "band" },
  { id: "stamp", label: "Stamps", icon: "stamp" },
  { id: "finish", label: "Finish", icon: "finish" },
];

export function PaintPanel({ studio, snap, onOffer }: WithOffer) {
  const { paintTool: tool, size } = snap;
  const sizeWord = ["small", "medium", "large"][size]!;
  const sizeBtn = (
    <Btn aria-label={`Size: ${sizeWord}`} onClick={() => studio.setPaint({ size: ((size + 1) % 3) as 0 | 1 | 2 })} className="!px-0">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7">
        <circle cx="12" cy="12" r={[3, 6, 10][size]} fill="currentColor" />
      </svg>
    </Btn>
  );
  const motifs = (kind: "band" | "stamp", list: Motif[]) => (
    <Strip label={kind === "band" ? "Bands" : "Stamps"}>
      {list.map((m, i) => {
        const locked = !studio.owns(kind, i);
        return (
          <Btn key={m.name} aria-label={locked ? `${m.name}, locked` : m.name} title={m.name} on={snap[kind] === i} className="relative overflow-hidden !px-1"
            onClick={() => (locked ? onOffer({ kind, i, name: m.name }) : studio.setPaint(kind === "band" ? { band: i } : { stamp: i }))}>
            <MotifIcon motif={m} wide={kind === "band" ? BANDS[i]!.aspect : undefined} />
            {locked && (
              <span className="absolute bottom-0 right-0 grid h-4 w-4 place-items-center rounded-tl-md bg-panel text-ink">
                <Icon name="lock" className="h-3 w-3" />
              </span>
            )}
          </Btn>
        );
      })}
    </Strip>
  );
  return (
    <>
      <div className={ROW}>
        <Seg items={PAINTERS} value={tool} onPick={(t) => studio.setPaint({ paintTool: t })} />
      </div>
      <div className={ROW}>
        {tool === "brush" && (
          <>
            {([0, 1, 2] as const).map((n) => (
              <Btn key={n} on={size === n} aria-label={["Small brush", "Medium brush", "Large brush"][n]} className="flex-1" onClick={() => studio.setPaint({ size: n })}>
                <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7">
                  <circle cx="12" cy="12" r={[3, 6, 10][n]} fill="currentColor" />
                </svg>
              </Btn>
            ))}
          </>
        )}
        {tool === "dip" && <p className="px-1 text-sm text-muted">Tap the pot to coat it all, or tap a handle to colour just that.</p>}
        {tool === "band" && (
          <>
            {sizeBtn}
            {motifs("band", BANDS)}
          </>
        )}
        {tool === "stamp" && (
          <>
            {sizeBtn}
            <Btn on={snap.ring} aria-label="Repeat all the way round" title="All the way round" onClick={() => studio.setPaint({ ring: !snap.ring })}>
              <Icon name="ring" className="h-6 w-6" />
            </Btn>
            {motifs("stamp", STAMPS)}
          </>
        )}
        {tool === "finish" && FINISHES.map((f, i) => {
          const locked = !studio.owns("finish", i);
          return (
            <Btn key={f.name} on={snap.finish === i} aria-label={locked ? `${f.name}, locked` : f.name} className="min-w-0 flex-1 !gap-0.5 !px-0.5 !text-[13px]"
              onClick={() => (locked ? onOffer({ kind: "finish", i, name: `${f.name} finish` }) : studio.setPaint({ finish: i }))}>
              {f.name}
              {locked && <Icon name="lock" className="h-3 w-3 shrink-0" />}
            </Btn>
          );
        })}
      </div>
      <div className={ROW}>
        {tool === "finish" ? (
          <p className="px-1 text-sm text-muted">Pick how the glaze shines. Drag to turn the pot and see.</p>
        ) : (
          <Strip label="Glazes">
            {[-1, ...GLAZES.keys()].map((i) => {
              const g = GLAZES[i];
              const locked = i >= 0 && !studio.owns("glaze", i);
              return (
                <Swatch key={i} hex={g?.hex ?? null} name={g?.name ?? "Bare clay"} on={snap.colour === i} locked={locked}
                  onClick={() => (locked ? onOffer({ kind: "glaze", i, name: `${g?.name} glaze` }) : studio.setPaint({ colour: i }))} />
              );
            })}
          </Strip>
        )}
      </div>
      <div className={ROW}>
        <Btn aria-label="Undo" disabled={!snap.canUndo} onClick={() => studio.undo()}>
          <Icon name="undo" />
        </Btn>
        <Btn aria-label="Redo" disabled={!snap.canRedo} onClick={() => studio.redo()}>
          <Icon name="redo" />
        </Btn>
        <Btn on={snap.spinning} onClick={() => studio.setPaint({ spinning: !snap.spinning })}>
          <Icon name="turn" />
          Spin
        </Btn>
        <Btn look="main" className="flex-1" onClick={() => studio.finishPot()}>
          Done
        </Btn>
      </div>
    </>
  );
}

const PRAISE = ["It's a start.", "That'll do nicely.", "Lovely work!", "It's perfect!"];
const MOODS = ["Quiet", "Sunday", "Little", "Lucky", "Morning", "Garden", "Harbour", "Dusty"];

export function DonePanel({ studio, snap, onShelf }: P & { onShelf: () => void }) {
  const { order, verdict } = snap;
  const [name, setName] = useState(() => (order ? `${order.who}'s ${FORMS[order.form]!.name}` : `${MOODS[snap.made % MOODS.length]} pot`));
  return (
    <>
      <div className={`${ROW} min-h-11 justify-between`}>
        {verdict ? <Stars n={verdict.stars} /> : <span className="font-display text-lg font-semibold">What a pot!</span>}
        {verdict && <span className="min-w-0 truncate font-display text-base font-semibold">{PRAISE[verdict.stars]}</span>}
        <Coins n={snap.thanks} className="before:content-['+']" />
      </div>
      <p className="flex min-h-11 items-center text-sm text-muted">
        {verdict && order
          ? `Shape ${verdict.shape}%. ${verdict.colourOk ? "The colour is just right" : `They hoped for more ${HUES[order.hue]!.word}`}${
              order.extra ? (verdict.extraOk ? `, and so ${order.extra.k === "band" ? "is" : "are"} the ${extraWords(order.extra).replace(/^an? /, "")}` : `, and ${extraWords(order.extra)}`) : ""
            }.`
          : "Give it a name and put it on your shelf."}
      </p>
      <input
        value={name}
        maxLength={28}
        aria-label="Name this pot"
        onChange={(e) => setName(e.target.value)}
        className="h-11 w-full select-text rounded-xl border border-line bg-paper px-3 text-base text-ink focus:outline-2 focus:outline-accent"
      />
      <div className={ROW}>
        <Btn onClick={() => studio.keepPainting()}>Keep painting</Btn>
        {snap.full ? (
          <Btn look="main" className="flex-1" onClick={onShelf}>Shelf full: make room</Btn>
        ) : (
          <Btn look="main" className="flex-1" onClick={() => studio.shelve(name)}>
            {order ? "Hand it over" : "Put on shelf"}
          </Btn>
        )}
      </div>
    </>
  );
}

export function ViewPanel({ studio, snap, pot, onRemove, onAgain }: P & { pot: ShelfPot; onRemove: () => void; onAgain: () => void }) {
  const [name, setName] = useState(pot.name);
  const [busy, setBusy] = useState(false);
  const at = snap.shelf.findIndex((p) => p.id === pot.id);
  const step = (d: number) => {
    const next = snap.shelf[(at + d + snap.shelf.length) % snap.shelf.length];
    if (next) studio.view(next);
  };
  const share = async () => {
    setBusy(true);
    try {
      const blob = await studio.card(pot);
      if (!blob) return;
      const file = new File([blob], "little-kiln-pot.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: pot.name });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } catch {
      // They closed the share menu.
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className={ROW}>
        <Btn aria-label="Previous pot" disabled={snap.shelf.length < 2} onClick={() => step(-1)}>
          <Icon name="left" />
        </Btn>
        <input
          value={name}
          maxLength={28}
          aria-label="Pot name"
          onChange={(e) => setName(e.target.value)}
          onBlur={() => studio.rename(pot.id, name)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="h-11 min-w-0 flex-1 select-text rounded-xl border border-line bg-paper px-2 text-center text-base font-semibold text-ink focus:outline-2 focus:outline-accent"
        />
        <Btn aria-label="Next pot" disabled={snap.shelf.length < 2} onClick={() => step(1)}>
          <Icon name="right" />
        </Btn>
      </div>
      <p className="flex min-h-11 items-center gap-2 text-sm text-muted">
        {pot.stars !== undefined && <Stars n={pot.stars} className="h-5 w-5" />}
        {pot.for ? `Made for ${pot.for}` : "Made just for fun"}, {new Date(pot.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
      </p>
      <div className={ROW}>
        <Btn className="flex-1" disabled={busy} onClick={() => void share()}>Share picture</Btn>
        <Btn className="flex-1" onClick={onAgain}>Use shape</Btn>
      </div>
      <div className={ROW}>
        <Btn className="text-danger" onClick={onRemove}>Remove</Btn>
        <Btn look="main" className="flex-1" onClick={() => studio.leaveView()}>Back to the wheel</Btn>
      </div>
    </>
  );
}

export function OfferCard({ studio, snap, offer, onDone }: P & { offer: Offer; onDone: () => void }) {
  const price = priceOf(offer.kind, offer.i);
  const short = price - snap.coins;
  const take = () => {
    if (!studio.unlock(offer.kind, offer.i)) return;
    if (offer.kind === "clay") studio.setClay(offer.i);
    else studio.setPaint(offer.kind === "glaze" ? { colour: offer.i } : { [offer.kind]: offer.i });
    onDone();
  };
  return (
    <div role="dialog" aria-label={`Unlock ${offer.name}`} className="absolute inset-x-2 bottom-2 z-20 mx-auto flex max-w-md items-center gap-2 rounded-2xl border border-line bg-panel p-2 pl-3 text-ink shadow-lg">
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{offer.name}</p>
        <p className="text-sm text-muted">
          {short > 0 ? `${short} more coins to go. Orders pay best.` : <Coins n={price} />}
        </p>
      </div>
      <Btn onClick={onDone}>{short > 0 ? "OK" : "Not now"}</Btn>
      {short <= 0 && <Btn look="main" onClick={take}>Unlock</Btn>}
    </div>
  );
}

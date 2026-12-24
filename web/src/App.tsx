import { GameConfirm, GameShell, GameTopbar, useSound } from "@freegamestore/games";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { orderText } from "./game/orders";
import { Studio } from "./game/studio";
import { Btn, Face, Icon } from "./ui/bits";
import { DonePanel, KilnPanel, type Offer, OfferCard, PaintPanel, ShapePanel, ViewPanel } from "./ui/Panels";
import { OrdersSheet, ShelfSheet } from "./ui/Sheets";

interface Ask {
  title: string;
  message: string;
  yes: () => void;
}

function Rules() {
  return (
    <div className="space-y-3 text-left">
      <p><b>Shape.</b> Drag the spinning clay up or down for height, and sideways to push it in or pull it out. Finger makes necks and grooves. Sponge smooths.</p>
      <p><b>Fire.</b> Open the kiln while the needle is in the green for the best colour and a few extra coins. A pot never breaks.</p>
      <p><b>Paint.</b> Brush, dip, or add bands and stamps. Drag beside the pot to turn it, or press Spin and hold the brush still for a neat ring. The crossed circle wipes back to bare clay.</p>
      <p><b>Orders.</b> Match the dotted outline, use the colour they like and add the pattern they ask for. Coins unlock more glazes, clays, stamps and bands. There's no timer and no wrong pot.</p>
      <p><b>Shelf.</b> Finished pots stay on your shelf in this browser. Turn them, rename them, share a picture or reuse the shape.</p>
      <p>
        More free games at{" "}
        <a className="font-semibold text-accent underline" href="https://freegamestore.online" target="_blank" rel="noreferrer">freegamestore.online</a>
      </p>
    </div>
  );
}

function Game({ studio, ask }: { studio: Studio; ask: (a: Ask) => void }) {
  const snap = useSyncExternalStore(studio.subscribe, studio.read);
  const canvas = useRef<HTMLCanvasElement>(null);
  const guide = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState<"orders" | "shelf" | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const { muted } = useSound();

  useEffect(() => {
    if (canvas.current && guide.current) return studio.attach(canvas.current, guide.current);
  }, [studio]);

  useEffect(() => studio.audio.setMuted(muted), [studio, muted]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") {
        setSheet(null);
        setOffer(null);
      } else studio.key(e);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [studio]);

  // The room goes dark when the page does.
  useEffect(() => {
    const look = () => {
      const m = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim().match(/^#(..)/);
      studio.setNight(m ? Number.parseInt(m[1]!, 16) < 128 : false);
    };
    look();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", look);
    const mo = new MutationObserver(look);
    mo.observe(document.documentElement, { attributes: true });
    return () => {
      mq.removeEventListener("change", look);
      mo.disconnect();
    };
  }, [studio]);

  const { phase, order, viewing } = snap;
  const firing = phase === "kiln" || phase === "cool";
  const guard = (message: string, go: () => void) => {
    if (studio.busy) ask({ title: "Leave this pot?", message, yes: go });
    else go();
  };

  if (snap.broken) {
    return <p className="grid h-full place-items-center p-6 text-center">Little Kiln needs 3D graphics, and this browser has them switched off. Try another browser.</p>;
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-paper text-ink landscape:flex-row">
      <div className="relative min-h-0 min-w-0 flex-1">
        <canvas ref={canvas} aria-label="Your pot on the wheel" className="absolute inset-0 block h-full w-full touch-none" />
        <canvas ref={guide} aria-hidden="true" className="pointer-events-none absolute inset-0 block h-full w-full" />

        {!firing && phase !== "view" && (
          <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start gap-2">
            {order ? (
              <button type="button" onClick={() => setSheet("orders")} className="pointer-events-auto flex min-h-11 min-w-0 max-w-sm flex-1 cursor-pointer items-center gap-2 rounded-2xl border border-line bg-panel py-1 pl-1 pr-3 text-left text-ink">
                <Face seed={order.face} className="h-10 w-10" />
                <span className="line-clamp-2 min-w-0 flex-1 text-xs leading-snug">{orderText(order)}</span>
                {phase === "shape" && <span className="font-display text-lg font-bold tabular-nums" aria-label={`Shape match ${snap.match} percent`}>{snap.match}%</span>}
              </button>
            ) : (
              <Btn className="pointer-events-auto" onClick={() => setSheet("orders")}>
                <Icon name="orders" />
                Orders
              </Btn>
            )}
            <Btn className="pointer-events-auto ml-auto" aria-label={`Your shelf, ${snap.shelf.length} pots`} onClick={() => setSheet("shelf")}>
              <Icon name="shelf" className="h-6 w-6" />
              {snap.shelf.length > 0 && <span className="tabular-nums">{snap.shelf.length}</span>}
            </Btn>
          </div>
        )}

        {snap.hint && !offer && (
          <p aria-live="polite" className="pointer-events-none absolute inset-x-3 bottom-2 mx-auto w-fit rounded-full bg-ink px-4 py-1.5 text-center text-sm font-semibold text-paper">{snap.hint}</p>
        )}
        {offer && <OfferCard studio={studio} snap={snap} offer={offer} onDone={() => setOffer(null)} />}
      </div>

      <div className="flex min-h-[205px] w-full shrink-0 flex-col items-center justify-center border-t border-line bg-panel p-2 landscape:min-h-0 landscape:w-[256px] landscape:border-l landscape:border-t-0 lg:landscape:w-[336px]">
        <div className="flex w-full max-w-lg flex-col items-center gap-1 [@media(min-height:600px)_and_(orientation:landscape)]:gap-3">
          {phase === "shape" && <ShapePanel studio={studio} snap={snap} onOffer={setOffer} />}
          {firing && <KilnPanel studio={studio} snap={snap} />}
          {phase === "paint" && <PaintPanel studio={studio} snap={snap} onOffer={setOffer} />}
          {phase === "done" && <DonePanel studio={studio} snap={snap} onShelf={() => setSheet("shelf")} />}
          {phase === "view" && viewing && (
            <ViewPanel key={viewing.id} studio={studio} snap={snap} pot={viewing}
              onAgain={() => (snap.phase === "view" && studio.holding
                ? ask({ title: "Leave this pot?", message: "The pot you were making will be cleared away.", yes: () => studio.throwAgain(viewing) })
                : studio.throwAgain(viewing))}
              onRemove={() => ask({ title: "Remove this pot?", message: `${viewing.name} will leave your shelf for good.`, yes: () => studio.remove(viewing.id) })} />
          )}
        </div>
      </div>

      {sheet === "orders" && (
        <OrdersSheet snap={snap} onClose={() => setSheet(null)} onSwap={(id) => studio.swapOrder(id)}
          onTake={(o) => {
            const go = () => {
              studio.takeOrder(o);
              setOffer(null);
              setSheet(null);
            };
            if (phase === "shape") go();
            else guard("A new order needs fresh clay, so this pot will be cleared away.", go);
          }} />
      )}
      {sheet === "shelf" && (
        <ShelfSheet snap={snap} onClose={() => setSheet(null)}
          onView={(p) => {
            studio.view(p);
            setOffer(null);
            setSheet(null);
          }} />
      )}
    </div>
  );
}

function Bar({ studio, ask }: { studio: Studio; ask: (a: Ask) => void }) {
  const snap = useSyncExternalStore(studio.subscribe, studio.read);
  return (
    <GameTopbar
      title="Little Kiln"
      stats={[{ label: "Coins", value: snap.coins, accent: true }, { label: "Pots", value: snap.made }]}
      rules={<Rules />}
      onRestart={() => {
        if (studio.busy) ask({ title: "Start this pot again?", message: "You'll get fresh clay. Your shelf and coins stay.", yes: () => studio.startOver() });
        else studio.startOver();
      }}
    />
  );
}

export default function App() {
  const [studio] = useState(() => new Studio());
  const [asked, setAsked] = useState<Ask | null>(null);
  return (
    <GameShell topbar={<Bar studio={studio} ask={setAsked} />}>
      <Game studio={studio} ask={setAsked} />
      <GameConfirm
        open={asked !== null}
        title={asked?.title ?? ""}
        message={asked?.message ?? ""}
        variant="danger"
        onCancel={() => setAsked(null)}
        onConfirm={() => {
          asked?.yes();
          setAsked(null);
        }}
      />
    </GameShell>
  );
}

import type { ButtonHTMLAttributes, ReactNode } from "react";

const ICONS = {
  undo: "M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2",
  redo: "m15 7 4.5 4.5L15 16M19 11.5h-9a5 5 0 0 0 0 10h2",
  turn: "M20 12a8 8 0 1 1-2.6-5.9M20 3.5v4h-4",
  close: "M6 6l12 12M18 6 6 18",
  brush: "M14.5 9.5 20 4M9 13c-2.5 0-3.5 1.8-3.5 4 0 1.3-1 2.2-2 2.5 1 .8 2.4 1 3.7 1 3 0 5.3-1.8 5.3-4.2C12.5 14.5 11 13 9 13Zm1.5-1 3-3.5 2 2-3.5 3",
  dip: "M12 3.5c3.2 4 5.5 6.8 5.5 10a5.5 5.5 0 0 1-11 0c0-3.2 2.3-6 5.5-10Z",
  band: "M4 8c2-3 4-3 5.5 0s3.5 3 5 0 3.5-3 5.5 0M4 16c2-3 4-3 5.5 0s3.5 3 5 0 3.5-3 5.5 0",
  stamp: "M9.5 13V9.5a3 3 0 1 1 5 0V13M5 17v-2.5A1.5 1.5 0 0 1 6.5 13h11a1.5 1.5 0 0 1 1.5 1.5V17ZM5 20.5h14",
  finish: "M12 3v4M12 17v4M3 12h4M17 12h4M6.5 6.5 8.5 8.5M15.5 15.5l2 2M17.5 6.5l-2 2M8.5 15.5l-2 2",
  shelf: "M3 11h18M3 20h18M6.5 11V7.5C6.5 6 5.5 6 5.5 4.5h5c0 1.5-1 1.5-1 3V11M14 11V6h4v5M8 20v-4.5h5V20",
  orders: "M7 4h10a1 1 0 0 1 1 1v15l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1ZM9.5 9h5M9.5 13h5",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6Z",
  ring: "M12 5.5c4.7 0 8.5 2.9 8.5 6.5s-3.8 6.5-8.5 6.5S3.5 15.6 3.5 12 7.3 5.5 12 5.5Z",
  left: "M15 5l-7 7 7 7",
  right: "m9 5 7 7-7 7",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={name === "ring" ? "0.1 4.6" : undefined}>
      <path d={ICONS[name]} />
    </svg>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: "main" | "plain" | "quiet"; on?: boolean; children: ReactNode };

export function Btn({ look = "plain", on, className = "", children, ...rest }: BtnProps) {
  const skin =
    look === "main"
      ? "bg-accent text-paper border-accent"
      : on
        ? "bg-ink text-paper border-ink"
        : look === "quiet"
          ? "border-transparent text-ink"
          : "bg-paper text-ink border-line";
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-semibold leading-tight focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent active:scale-95 disabled:cursor-default disabled:opacity-35 ${skin} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Coins({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-bold tabular-nums ${className}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
        <circle cx="8" cy="8" r="7" fill="#d9982b" />
        <circle cx="8" cy="8" r="4.6" fill="none" stroke="#fff3cf" strokeWidth="1.3" />
      </svg>
      {n}
      <span className="sr-only">coins</span>
    </span>
  );
}

export function Stars({ n, className = "h-6 w-6" }: { n: number; className?: string }) {
  return (
    <span role="img" aria-label={`${n} of 3 stars`} className="inline-flex shrink-0">
      {[1, 2, 3].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`${className} ${i <= n ? "text-warning" : "text-line"}`} fill="currentColor">
          <path d="m12 2.5 2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.4 9.5l6.7-.9Z" />
        </svg>
      ))}
    </span>
  );
}

const SKIN = ["#f3cfb1", "#e2ab82", "#c68659", "#97603c", "#6d4229"];
const HAIR = ["#2b211d", "#5a3825", "#a3622f", "#d8a850", "#9b9691", "#7c2f24"];
const TOPS = ["#3f7f8c", "#c5663d", "#6f8f55", "#8a5a83", "#d0a03f", "#4c5f96"];

/** A customer's face, always the same for the same number. */
export function Face({ seed, className = "h-11 w-11" }: { seed: number; className?: string }) {
  const at = <T,>(list: T[], salt: number): T => list[Math.floor(seed / salt) % list.length]!;
  const skin = at(SKIN, 1);
  const hair = at(HAIR, 7);
  const style = Math.floor(seed / 53) % 5;
  const glasses = Math.floor(seed / 311) % 3 === 0;
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={`${className} shrink-0 rounded-full`}>
      <rect width="48" height="48" fill="#ecdcc6" />
      {style === 0 && <path d="M11 24c-1-14 27-14 26 0l1 16H10Z" fill={hair} />}
      {style === 3 && <circle cx="24" cy="8" r="6" fill={hair} />}
      <path d="M8 50c0-10 7-14 16-14s16 4 16 14Z" fill={at(TOPS, 41)} />
      <rect x="20" y="30" width="8" height="9" rx="4" fill={skin} />
      <ellipse cx="24" cy="23" rx="10.5" ry="12" fill={skin} />
      {style !== 4 && <path d={style === 2 ? "M13 22C11 6 37 6 35 22c-3-1-5-4-6-7-4 4-11 5-16 7Z" : "M13 21C12 7 36 7 35 21c-2-5-6-7-11-7s-9 2-11 7Z"} fill={hair} />}
      {style === 4 && <path d="M12.5 19C13 8 35 8 35.5 19Z" fill={at(TOPS, 97)} />}
      <circle cx="20" cy="24" r="1.3" fill="#2b211d" />
      <circle cx="28" cy="24" r="1.3" fill="#2b211d" />
      <path d="M20.5 29c2 2 5 2 7 0" fill="none" stroke="#2b211d" strokeWidth="1.3" strokeLinecap="round" />
      {glasses && <path d="M16.5 24a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0m8 0a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0" fill="none" stroke="#3a3430" strokeWidth="1.1" />}
    </svg>
  );
}

/** A panel that covers the studio, with its own close button. */
export function Sheet({ title, note, onClose, children }: { title: string; note?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <section role="dialog" aria-label={title} className="absolute inset-0 z-30 flex flex-col bg-paper text-ink">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line pl-4 pr-1.5">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        <span className="min-w-0 flex-1 truncate text-sm text-muted">{note}</span>
        <Btn look="quiet" aria-label="Close" onClick={onClose} autoFocus>
          <Icon name="close" className="h-6 w-6" />
        </Btn>
      </header>
      <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-3">{children}</div>
    </section>
  );
}

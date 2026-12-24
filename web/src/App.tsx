import {
  GameAuth,
  GameResultScreen,
  GameShell,
  GameTopbar,
  ScorePopup,
  StartScreen,
  useHaptics,
  useParticles,
  useShake,
} from "@freegamestore/games";
import { useRef, useState } from "react";
import { useHighScore } from "./hooks/useHighScore";
import { nextOrb, pointsFor, ROUNDS } from "./lib/orbs";

type Phase = "start" | "play" | "done";

const HOW_TO_PLAY = [
  { heading: "Tap the orb", text: "A glowing orb appears. Tap it as fast as you can." },
  { heading: "Be quick", text: "The faster the tap, the more points you score." },
  { heading: `${ROUNDS} orbs`, text: "Clear them all to finish the round." },
] as const;

/**
 * Example game: tap the orb. It shows the start screen, the feel kit (particles,
 * score pop-ups, shake, haptics) and the result screen. Replace it with your game.
 */
export default function App() {
  const [phase, setPhase] = useState<Phase>("start");
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const [orb, setOrb] = useState(nextOrb());
  const [pops, setPops] = useState<{ id: number; points: number; x: number; y: number }[]>([]);
  const [best, updateBest] = useHighScore("Little Kiln-best");
  const [isNewBest, setIsNewBest] = useState(false);
  const shownAt = useRef(0);
  const popId = useRef(0);
  const areaRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particles = useParticles(canvasRef);
  const shake = useShake(areaRef);
  const haptics = useHaptics();

  function start() {
    setScore(0);
    setRound(0);
    setOrb(nextOrb());
    shownAt.current = performance.now();
    setPhase("play");
  }

  function tap() {
    const points = pointsFor(performance.now() - shownAt.current);
    const area = areaRef.current?.getBoundingClientRect();
    const x = ((area?.width ?? 0) * orb.x) / 100;
    const y = ((area?.height ?? 0) * orb.y) / 100;
    particles.burst(x, y, ["#f59e0b", "#22c55e", "#3b82f6"], {
      count: 18,
      speed: [120, 320],
      size: [3, 6],
      life: 0.7,
    });
    haptics.pulse(15);
    popId.current += 1;
    setPops((p) => [...p, { id: popId.current, points, x, y }]);
    const total = score + points;
    setScore(total);
    if (round + 1 >= ROUNDS) {
      setIsNewBest(total > best);
      updateBest(total);
      shake();
      haptics.pulse([30, 40, 30]);
      setPhase("done");
      return;
    }
    setRound(round + 1);
    setOrb(nextOrb());
    shownAt.current = performance.now();
  }

  if (phase === "start") {
    return (
      <GameShell topbar={<GameTopbar title="Little Kiln" score={0} />}>
        <GameAuth />
        <StartScreen
          title="Little Kiln"
          tagline="Tap the orbs, fast."
          howToPlay={HOW_TO_PLAY}
          onPlay={start}
        />
      </GameShell>
    );
  }

  return (
    <GameShell topbar={<GameTopbar title="Little Kiln" showScore score={score} stats={[{ label: "Best", value: best }]} />}>
      <GameAuth />
      <div ref={areaRef} className="relative h-full w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        {phase === "play" && (
          <button
            type="button"
            aria-label={`Orb ${round + 1} of ${ROUNDS}. Tap it.`}
            onClick={tap}
            // dynamic: the orb moves to a random spot each round
            style={{ left: `${orb.x}%`, top: `${orb.y}%` }}
            className="absolute size-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-lg outline-none transition-transform active:scale-90 focus-visible:ring-4 focus-visible:ring-accent-ink motion-reduce:transition-none"
          />
        )}
        {pops.map((p) => (
          <ScorePopup
            key={p.id}
            points={p.points}
            x={p.x}
            y={p.y}
            onDone={() => setPops((all) => all.filter((q) => q.id !== p.id))}
          />
        ))}
      </div>
      {phase === "done" && (
        <GameResultScreen
          tone="win"
          title="Round complete"
          message={`You cleared all ${ROUNDS} orbs.`}
          stats={[
            { label: "Score", value: String(score) },
            { label: "Best", value: String(best) },
          ]}
          badge={isNewBest ? "New best!" : undefined}
          action={{ label: "Play again", onClick: start }}
        />
      )}
    </GameShell>
  );
}

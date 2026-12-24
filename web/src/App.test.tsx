import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./game/renderer", () => ({
  Renderer: class {
    draw() {}
  },
}));

let frame: FrameRequestCallback = () => {};
let now = 0;
let root: Root;
let box: HTMLElement;

/** Enough of a canvas for the paint code to run without a browser. */
const pen = new Proxy({} as Record<string, unknown>, {
  get: (t, k: string) => t[k] ?? (k === "getImageData" ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => undefined),
  set: (t, k: string, v) => {
    t[k] = v;
    return true;
  },
});

const run = (seconds: number) =>
  act(async () => {
    for (let i = 0; i < seconds * 30; i++) frame((now += 33));
  });

const button = (name: string | RegExp) => {
  const hit = [...box.querySelectorAll("button")].find((b) => {
    const label = b.getAttribute("aria-label") ?? b.textContent ?? "";
    return typeof name === "string" ? label === name : name.test(label);
  });
  if (!hit) throw new Error(`No button ${name}: ${[...box.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent).join(" | ")}`);
  return hit;
};
const press = (name: string | RegExp) => act(async () => button(name).click());

beforeEach(async () => {
  localStorage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
    frame = f;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(pen as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/jpeg;base64,AA==");
  const { default: App } = await import("./App");
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
  await act(async () => root.render(<App />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("takes an order from clay to the shelf", async () => {
  await press("Orders");
  await press(/^Make a/);
  await press(/^Handles/);
  await press("Fire it in the kiln");
  await run(5);
  await press("Open the kiln");
  await run(4);
  for (const t of ["Dip", "Bands", "Stamps", "Finish", "Brush"]) await press(t);
  await press("Gold, locked");
  expect(box.textContent).toContain("more coins to go");
  await press("OK");
  await press("Done");
  expect(box.textContent).toContain("Shape");
  await press("Hand it over");
  await press(/^Your shelf, 1/);
  await act(async () => box.querySelector<HTMLButtonElement>("li button")!.click());
  expect(box.textContent).toContain("Made for");
  await press("Back to the wheel");
  await run(1);
  expect(button("Fire it in the kiln").disabled).toBe(true);
  const saved = JSON.parse(localStorage.getItem("little-kiln-v1")!);
  expect(saved.shelf).toHaveLength(1);
  expect(saved.delivered).toBe(1);
  expect(saved.orders).toHaveLength(4);
}, 20000);

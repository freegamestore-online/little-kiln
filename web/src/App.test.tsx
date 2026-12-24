import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App";
import { ROUNDS } from "./lib/orbs";

describe("App", () => {
  beforeEach(() => localStorage.clear());

  it("opens on the start screen", () => {
    render(<App />);
    expect(screen.getByRole("button", { name: /^play$/i })).toBeTruthy();
  });

  it("plays through every orb and shows the result screen", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /^play$/i }));
    for (let i = 0; i < ROUNDS; i++) {
      fireEvent.click(screen.getByRole("button", { name: /^orb \d+ of/i }));
    }
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("button", { name: /play again/i })).toBeTruthy();
    expect(Number(localStorage.getItem("Little Kiln-best"))).toBeGreaterThan(0);
  });
});

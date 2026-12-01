import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe("Afterlight entry point", () => {
  it("renders the orb objective, maze canvas, and touch controls", async () => {
    const markupRoot = { innerHTML: "" };
    const element = () => ({
      addEventListener: vi.fn(),
      classList: { add: vi.fn(), remove: vi.fn() },
      querySelector: () => ({ textContent: "" }),
      setAttribute: vi.fn(),
      textContent: "",
    });
    const canvas = {
      width: 600,
      height: 456,
      getContext: () =>
        new Proxy(
          {},
          {
            get: (_, name) =>
              name === "createRadialGradient" ? () => ({ addColorStop: vi.fn() }) : vi.fn(),
          },
        ),
    };
    const elements = new Map([
      [".game-board", canvas],
      [".game-overlay", element()],
      [".start-button", element()],
      [".orb-count", element()],
      [".lives-count", element()],
      [".status-text", element()],
      [".game-message", element()],
      [".restart-button", element()],
    ]);
    const app = {
      ...markupRoot,
      querySelector: (selector) => elements.get(selector),
      querySelectorAll: () => [],
    };
    vi.stubGlobal("document", {
      querySelector: () => app,
      createElement: () => ({ getContext: () => new Proxy({}, { get: () => vi.fn() }) }),
    });
    vi.stubGlobal("window", { addEventListener: vi.fn() });
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    vi.stubGlobal("performance", { now: () => 0 });

    await import("../src/main.ts");

    expect(app.innerHTML).toContain("Collect <strong>100 orbs</strong>");
    expect(app.innerHTML).toContain('canvas class="game-board"');
    expect(app.innerHTML).toContain('data-direction="up"');
  });

  it("explains a missing main element instead of silently rendering nothing", async () => {
    vi.stubGlobal("document", { querySelector: () => null });

    await expect(import("../src/main.ts")).rejects.toThrow(
      "The page is missing its #app main element.",
    );
  });
});

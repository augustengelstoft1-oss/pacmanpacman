import { describe, expect, it } from "vitest";
import {
  DIRECTIONS,
  ORB_GOAL,
  TOTAL_ORBS,
  chooseGhostStep,
  createLevel,
  isWalkable,
} from "../src/game.ts";

describe("Afterlight maze", () => {
  it("provides at least 100 reachable orbs and a walkable route to the exit", () => {
    const level = createLevel();
    const reachable = new Set([`${level.spawn.x},${level.spawn.y}`]);
    const queue = [level.spawn];

    while (queue.length > 0) {
      const point = queue.shift();
      for (const direction of Object.values(DIRECTIONS)) {
        const next = { x: point.x + direction.x, y: point.y + direction.y };
        const key = `${next.x},${next.y}`;
        if (isWalkable(level.walls, next) && !reachable.has(key)) {
          reachable.add(key);
          queue.push(next);
        }
      }
    }

    expect(level.orbs.size).toBe(TOTAL_ORBS);
    expect(reachable.size).toBeGreaterThanOrEqual(ORB_GOAL);
    expect(reachable.has(`${level.exit.x},${level.exit.y}`)).toBe(true);
    expect([...level.orbs].every((orb) => reachable.has(orb))).toBe(true);
  });

  it("keeps every ghost spawn on a walkable tile", () => {
    const level = createLevel();

    expect(level.ghosts).toHaveLength(3);
    expect(level.ghosts.every((ghost) => isWalkable(level.walls, ghost))).toBe(true);
  });

  it("hunts when the player is close and wanders when they are out of sight", () => {
    const walls = Array.from({ length: 7 }, (_, y) =>
      Array.from({ length: 7 }, (_, x) => x === 0 || y === 0 || x === 6 || y === 6),
    );

    expect(chooseGhostStep(walls, { x: 2, y: 3 }, { x: 4, y: 3 }, "left", () => 0)).toEqual({
      point: { x: 3, y: 3 },
      direction: "right",
    });
    expect(chooseGhostStep(walls, { x: 2, y: 3 }, { x: 5, y: 5 }, "right", () => 0)).toEqual({
      point: { x: 2, y: 2 },
      direction: "up",
    });
  });
});

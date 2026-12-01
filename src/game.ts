export const TILE_SIZE = 24;
export const ORB_GOAL = 100;
export const TOTAL_ORBS = 150;

export type Point = { x: number; y: number };
export type Direction = "up" | "down" | "left" | "right";

export const DIRECTIONS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export type Level = {
  walls: boolean[][];
  orbs: Set<string>;
  spawn: Point;
  exit: Point;
  ghosts: Point[];
};

const pointKey = (point: Point) => `${point.x},${point.y}`;

export function createLevel(): Level {
  const width = 25;
  const height = 19;
  const walls = Array.from({ length: height }, (_, y) =>
    Array.from(
      { length: width },
      (_, x) => x === 0 || y === 0 || x === width - 1 || y === height - 1,
    ),
  );
  const crossings = [
    [3, 11, 19],
    [5, 13, 21],
    [3, 11, 19],
    [5, 13, 21],
  ];

  for (let band = 0; band < crossings.length; band += 1) {
    const horizontalY = (band + 1) * 4;
    for (let x = 1; x < width - 1; x += 1) {
      if (!crossings[band]!.includes(x)) walls[horizontalY]![x] = true;
    }

    const verticalStart = horizontalY - 3;
    for (const x of [7, 12, 17]) {
      const gapY = verticalStart + ((band + Math.floor(x / 5)) % 3);
      for (let y = verticalStart; y < horizontalY; y += 1) {
        if (y !== gapY) walls[y]![x] = true;
      }
    }
  }

  const spawn = { x: 1, y: 1 };
  const exit = { x: width - 2, y: height - 2 };
  const safePositions: Point[] = [
    { x: 11, y: 9 },
    { x: 13, y: 9 },
    { x: 11, y: 11 },
  ].map((point) => {
    if (!walls[point.y]![point.x]) return point;
    return findNearestOpen(walls, point);
  });
  const forbidden = new Set([pointKey(spawn), pointKey(exit), ...safePositions.map(pointKey)]);
  const candidates: Point[] = [];

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const point = { x, y };
      if (walls[y]![x] || forbidden.has(pointKey(point))) continue;
      if (Math.abs(x - spawn.x) + Math.abs(y - spawn.y) < 3) continue;
      candidates.push(point);
    }
  }

  const orbs = new Set<string>();
  for (let index = 0; index < TOTAL_ORBS; index += 1) {
    const candidateIndex = Math.floor((index * candidates.length) / TOTAL_ORBS);
    const point = candidates[candidateIndex];
    if (point) orbs.add(pointKey(point));
  }

  return { walls, orbs, spawn, exit, ghosts: safePositions };
}

function findNearestOpen(walls: boolean[][], origin: Point): Point {
  const points = walls
    .flatMap((row, y) => row.map((wall, x) => ({ x, y, wall })))
    .filter((point) => !point.wall)
    .sort(
      (a, b) =>
        Math.abs(a.x - origin.x) +
        Math.abs(a.y - origin.y) -
        Math.abs(b.x - origin.x) -
        Math.abs(b.y - origin.y),
    );
  const nearest = points[0];
  if (!nearest) throw new Error("The maze has no walkable tiles.");
  return { x: nearest.x, y: nearest.y };
}

export function isWalkable(walls: boolean[][], point: Point): boolean {
  return walls[point.y]?.[point.x] === false;
}

export function chooseGhostStep(
  walls: boolean[][],
  ghost: Point,
  player: Point,
  previous: Direction,
  random: () => number = Math.random,
): { point: Point; direction: Direction } {
  const options = (Object.keys(DIRECTIONS) as Direction[])
    .map((direction) => ({
      direction,
      point: { x: ghost.x + DIRECTIONS[direction].x, y: ghost.y + DIRECTIONS[direction].y },
    }))
    .filter(({ point }) => isWalkable(walls, point));
  if (options.length === 0) return { point: ghost, direction: previous };

  const distance = Math.abs(ghost.x - player.x) + Math.abs(ghost.y - player.y);
  if (distance <= 4) {
    const closer = options.filter(
      ({ point }) => Math.abs(point.x - player.x) + Math.abs(point.y - player.y) < distance,
    );
    if (closer.length > 0) return closer[Math.floor(random() * closer.length)]!;
  }

  const alternatives = options.filter(({ direction }) => direction !== previous);
  const wandering = alternatives.length > 0 ? alternatives : options;
  return wandering[Math.floor(random() * wandering.length)]!;
}

import "./style.css";
import {
  DIRECTIONS,
  ORB_GOAL,
  TILE_SIZE,
  chooseGhostStep,
  createLevel,
  isWalkable,
  type Direction,
  type Point,
} from "./game";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("The page is missing its #app main element.");

app.innerHTML = `
  <div class="game-shell">
    <header class="topbar">
      <a class="wordmark" href="#app" aria-label="Afterlight home"><span class="wordmark-icon" aria-hidden="true">✳</span> AFTERLIGHT</a>
      <p class="topbar-note"><span class="live-dot" aria-hidden="true"></span> NIGHT SHIFT · SECTOR 07</p>
      <button class="sound-button restart-button" type="button">RESTART <span aria-hidden="true">↻</span></button>
    </header>

    <div class="game-layout">
      <section class="intro" aria-labelledby="game-title">
        <p class="eyebrow"><span aria-hidden="true">01</span> &nbsp; THE LAST EXIT</p>
        <h1 id="game-title">Light the way<br />out<span class="title-period">.</span></h1>
        <p class="intro-copy">The lights went out. The ghosts didn’t. Collect <strong>100 orbs</strong> to unlock the exit—and stay out of sight.</p>
        <div class="objective-card">
          <div class="objective-orb" aria-hidden="true">✳</div>
          <div><span class="card-label">YOUR OBJECTIVE</span><strong>100 <span>orbs</span></strong></div>
          <span class="objective-arrow" aria-hidden="true">↗</span>
        </div>
        <div class="how-to-play">
          <p class="card-label">HOW TO PLAY</p>
          <div class="instruction-row"><span class="key-icon" aria-hidden="true">↑</span><span>One key press = one step. <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows</span></div>
          <div class="instruction-row"><span class="key-icon escape-icon" aria-hidden="true">◉</span><span>Ghosts can only see a few tiles ahead</span></div>
          <div class="instruction-row"><span class="key-icon exit-icon" aria-hidden="true">↗</span><span>Reach the green exit after 100 orbs</span></div>
        </div>
        <p class="whisper"><span aria-hidden="true">✦</span> KEEP MOVING. THEY HEAR YOU.</p>
      </section>

      <section class="arcade" aria-label="Afterlight game">
        <div class="arcade-top">
          <div class="status-block"><span class="card-label">ORBS FOUND</span><strong class="orb-count">0<span> / 100</span></strong></div>
          <div class="status-center"><span class="signal" aria-hidden="true"></span><span class="status-text">SIGNAL LOST</span></div>
          <div class="status-block lives-block"><span class="card-label">ATTEMPT</span><strong class="lives-count" aria-label="Attempt 1">1</strong></div>
        </div>
        <div class="board-wrap">
          <canvas class="game-board" width="600" height="456" role="img" aria-label="Maze game. Press arrow keys or WASD to step, collect 100 orbs, then find the exit."></canvas>
          <div class="game-overlay">
            <div class="overlay-card">
              <span class="overlay-mark" aria-hidden="true">✳</span>
              <p class="overlay-eyebrow">CAN YOU FIND THE LIGHT?</p>
              <h2 class="overlay-title">The dark is listening.</h2>
              <p class="overlay-description">Collect 100 orbs. Find the exit. Don’t let them get close.</p>
              <button class="start-button" type="button">ENTER THE MAZE <span aria-hidden="true">↗</span></button>
              <p class="overlay-hint">ARROW KEYS OR WASD · ONE STEP PER PRESS</p>
            </div>
          </div>
        </div>
        <div class="board-footer">
          <span><span class="legend-dot player-dot" aria-hidden="true"></span> YOU</span>
          <span><span class="legend-dot orb-dot" aria-hidden="true"></span> ORBS</span>
          <span><span class="legend-dot ghost-dot" aria-hidden="true"></span> GHOSTS</span>
          <span class="footer-right">EXIT <span class="exit-symbol" aria-hidden="true">↗</span></span>
        </div>
        <div class="mobile-controls" aria-label="Touch controls">
          <button type="button" data-direction="up" aria-label="Move up">↑</button>
          <div class="mobile-control-row">
            <button type="button" data-direction="left" aria-label="Move left">←</button>
            <button type="button" data-direction="down" aria-label="Move down">↓</button>
            <button type="button" data-direction="right" aria-label="Move right">→</button>
          </div>
        </div>
        <p class="game-message" aria-live="polite"></p>
      </section>
    </div>
    <footer class="page-footer"><span>AFTERLIGHT <span class="footer-divider">/</span> A LITTLE GAME ABOUT KEEPING YOUR LIGHT</span><span>NO MAP. NO MERCY. JUST YOU.</span></footer>
  </div>
`;

const canvas = app.querySelector<HTMLCanvasElement>(".game-board");
const context = canvas?.getContext("2d", { alpha: false });
const overlay = app.querySelector<HTMLElement>(".game-overlay");
const startButton = app.querySelector<HTMLButtonElement>(".start-button");
const countElement = app.querySelector<HTMLElement>(".orb-count");
const livesElement = app.querySelector<HTMLElement>(".lives-count");
const statusElement = app.querySelector<HTMLElement>(".status-text");
const messageElement = app.querySelector<HTMLElement>(".game-message");
if (
  !canvas ||
  !context ||
  !overlay ||
  !startButton ||
  !countElement ||
  !livesElement ||
  !statusElement ||
  !messageElement
) {
  throw new Error("The game controls could not be initialized.");
}
const ctx = context;

const PLAYER_STEP_MS = 95;
const GHOST_COLORS = ["#ff7585", "#a58bff", "#ffae6a"];
const FACING_ANGLE: Record<Direction, number> = {
  right: 0,
  down: Math.PI / 2,
  left: Math.PI,
  up: -Math.PI / 2,
};

type Mover = Point & { fromX: number; fromY: number; start: number; duration: number };
type Ghost = Mover & { previous: Direction; nextMoveAt: number };

const level = createLevel();
const mapWidth = level.walls[0]!.length * TILE_SIZE;
const mapHeight = level.walls.length * TILE_SIZE;
canvas.width = mapWidth;
canvas.height = mapHeight;

function newMover(point: Point): Mover {
  return { x: point.x, y: point.y, fromX: point.x, fromY: point.y, start: 0, duration: 1 };
}

function visual(mover: Mover, now: number): Point {
  const progress = Math.min(1, Math.max(0, (now - mover.start) / mover.duration));
  const eased = 1 - (1 - progress) * (1 - progress);
  return {
    x: mover.fromX + (mover.x - mover.fromX) * eased,
    y: mover.fromY + (mover.y - mover.fromY) * eased,
  };
}

function moveTo(mover: Mover, target: Point, now: number, duration: number) {
  const current = visual(mover, now);
  mover.fromX = current.x;
  mover.fromY = current.y;
  mover.x = target.x;
  mover.y = target.y;
  mover.start = now;
  mover.duration = duration;
}

function step(from: Point, toward: Direction): Point {
  return { x: from.x + DIRECTIONS[toward].x, y: from.y + DIRECTIONS[toward].y };
}

function pointKey(point: Point) {
  return `${point.x},${point.y}`;
}

const player = newMover(level.spawn);
const ghosts: Ghost[] = level.ghosts.map((point) => ({
  ...newMover(point),
  previous: "up",
  nextMoveAt: 0,
}));
const collected = new Set<string>();
let facing: Direction = "right";
let running = false;
let frameId = 0;
let attempt = 1;
let heldDirection: Direction | null = null;
let holdStartedAt = 0;
let nextHoldStepAt = 0;

const HOLD_DELAY_MS = 170;
const HOLD_SLOW_MS = 135;
const HOLD_FAST_MS = 90;
const HOLD_RAMP_MS = 900;

const wallLayer = document.createElement("canvas");
wallLayer.width = mapWidth;
wallLayer.height = mapHeight;
const wallContext = wallLayer.getContext("2d");
if (!wallContext) throw new Error("The game board could not be initialized.");
level.walls.forEach((row, y) =>
  row.forEach((isWall, x) => {
    if (!isWall) return;
    const px = x * TILE_SIZE;
    const py = y * TILE_SIZE;
    wallContext.fillStyle = "#16223a";
    wallContext.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    wallContext.fillStyle = "#213452";
    wallContext.fillRect(px + 3, py + 3, TILE_SIZE - 6, 2);
  }),
);

function updateHud() {
  countElement!.innerHTML = `${collected.size}<span> / ${ORB_GOAL}</span>`;
  livesElement!.textContent = String(attempt);
  livesElement!.setAttribute("aria-label", `Attempt ${attempt}`);
}

function drawGhost(ghost: Mover, color: string, now: number) {
  const position = visual(ghost, now);
  const cx = position.x * TILE_SIZE + TILE_SIZE / 2;
  const cy = position.y * TILE_SIZE + TILE_SIZE / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 9, Math.PI, 0);
  ctx.lineTo(cx + 9, cy + 8);
  ctx.lineTo(cx + 3, cy + 5);
  ctx.lineTo(cx, cy + 8);
  ctx.lineTo(cx - 3, cy + 5);
  ctx.lineTo(cx - 9, cy + 8);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx - 3, cy - 1, 2.5, 0, Math.PI * 2);
  ctx.arc(cx + 3, cy - 1, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#26344a";
  ctx.beginPath();
  ctx.arc(cx - 3, cy, 1, 0, Math.PI * 2);
  ctx.arc(cx + 3, cy, 1, 0, Math.PI * 2);
  ctx.fill();
}

function draw(now: number) {
  const unlocked = collected.size >= ORB_GOAL;
  const me = visual(player, now);
  const meX = me.x * TILE_SIZE + TILE_SIZE / 2;
  const meY = me.y * TILE_SIZE + TILE_SIZE / 2;

  ctx.fillStyle = "#080d19";
  ctx.fillRect(0, 0, mapWidth, mapHeight);
  ctx.drawImage(wallLayer, 0, 0);

  for (const key of level.orbs) {
    if (collected.has(key)) continue;
    const [x, y] = key.split(",").map(Number) as [number, number];
    const near = Math.abs(x - me.x) + Math.abs(y - me.y) < 5;
    ctx.beginPath();
    ctx.arc(
      x * TILE_SIZE + TILE_SIZE / 2,
      y * TILE_SIZE + TILE_SIZE / 2,
      near ? 2.5 : 1.5,
      0,
      6.2832,
    );
    ctx.fillStyle = near ? "#89d8ce" : "#31525a";
    ctx.fill();
  }

  const exitX = level.exit.x * TILE_SIZE;
  const exitY = level.exit.y * TILE_SIZE;
  ctx.fillStyle = unlocked ? "#9af47a" : "#31423c";
  ctx.fillRect(exitX + 5, exitY + 5, TILE_SIZE - 10, TILE_SIZE - 10);
  ctx.fillStyle = "#0a1019";
  ctx.font = "bold 12px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("↗", exitX + TILE_SIZE / 2, exitY + TILE_SIZE / 2);

  ghosts.forEach((ghost, index) => {
    const position = visual(ghost, now);
    if (Math.abs(position.x - me.x) + Math.abs(position.y - me.y) <= 4.5) {
      drawGhost(ghost, GHOST_COLORS[index % GHOST_COLORS.length]!, now);
    }
  });

  ctx.save();
  ctx.translate(meX, meY);
  ctx.rotate(FACING_ANGLE[facing]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 10, 0.5, Math.PI * 2 - 0.5);
  ctx.closePath();
  ctx.fillStyle = "#ffe178";
  ctx.fill();
  ctx.restore();

  const shade = ctx.createRadialGradient(meX, meY, 3 * TILE_SIZE, meX, meY, 9 * TILE_SIZE);
  shade.addColorStop(0, "rgb(8 13 25 / 0%)");
  shade.addColorStop(1, "rgb(8 13 25 / 55%)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, mapWidth, mapHeight);
}

function endGame(won: boolean) {
  running = false;
  cancelAnimationFrame(frameId);
  statusElement!.textContent = won ? "SIGNAL RESTORED" : "SIGNAL LOST";
  messageElement!.textContent = won
    ? "You found the light. The maze is quiet now."
    : "The ghosts got you. Start again when you’re ready.";
  startButton!.textContent = won ? "PLAY AGAIN" : "TRY AGAIN";
  overlay!.classList.remove("is-hidden");
  overlay!.querySelector(".overlay-eyebrow")!.textContent = won
    ? "YOU MADE IT OUT"
    : "THE DARK CAUGHT UP";
  overlay!.querySelector(".overlay-title")!.textContent = won
    ? "A light in the dark."
    : "The maze keeps you.";
  overlay!.querySelector(".overlay-description")!.textContent = won
    ? "100 orbs, one open door. Beautifully done."
    : `${collected.size} orbs found. The exit is still out there.`;
  draw(performance.now());
}

function caughtCheck(now: number): boolean {
  if (!ghosts.some((ghost) => ghost.x === player.x && ghost.y === player.y)) return false;
  const lost = collected.size;
  attempt += 1;
  resetRun(now);
  messageElement!.textContent = `Caught with ${lost} orbs! Starting over.`;
  return true;
}

function stepPlayer(toward: Direction) {
  if (!running) return;
  facing = toward;
  const next = step(player, toward);
  if (!isWalkable(level.walls, next)) return;
  const now = performance.now();
  moveTo(player, next, now, PLAYER_STEP_MS);

  if (level.orbs.has(pointKey(next)) && !collected.has(pointKey(next))) {
    collected.add(pointKey(next));
    updateHud();
    if (collected.size === ORB_GOAL) {
      statusElement!.textContent = "EXIT UNLOCKED";
      messageElement!.textContent = "100 orbs! Find the green exit.";
    }
  }
  if (caughtCheck(now)) return;
  if (next.x === level.exit.x && next.y === level.exit.y && collected.size >= ORB_GOAL) {
    endGame(true);
  }
}

function frame(now: number) {
  if (!running) return;
  if (heldDirection && now >= nextHoldStepAt) {
    const ramp = Math.min(1, (now - holdStartedAt) / HOLD_RAMP_MS);
    nextHoldStepAt = now + HOLD_SLOW_MS + (HOLD_FAST_MS - HOLD_SLOW_MS) * ramp;
    stepPlayer(heldDirection);
    if (!running) return;
  }
  ghosts.forEach((ghost, index) => {
    if (now < ghost.nextMoveAt) return;
    const interval = 300 + index * 75;
    ghost.nextMoveAt = now + interval;
    const next = chooseGhostStep(level.walls, ghost, player, ghost.previous);
    ghost.previous = next.direction;
    moveTo(ghost, next.point, now, interval * 0.9);
  });
  caughtCheck(now);
  draw(now);
  frameId = requestAnimationFrame(frame);
}

function resetRun(now: number) {
  Object.assign(player, newMover(level.spawn));
  ghosts.forEach((ghost, index) => {
    Object.assign(ghost, newMover(level.ghosts[index]!), { previous: "up", nextMoveAt: now + 600 });
  });
  collected.clear();
  facing = "right";
  heldDirection = null;
  messageElement!.textContent = "";
  statusElement!.textContent = "GHOSTS NEARBY";
  updateHud();
}

function startGame() {
  cancelAnimationFrame(frameId);
  attempt = 1;
  resetRun(performance.now());
  overlay!.classList.add("is-hidden");
  running = true;
  frameId = requestAnimationFrame(frame);
}

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: "up",
  w: "up",
  W: "up",
  ArrowDown: "down",
  s: "down",
  S: "down",
  ArrowLeft: "left",
  a: "left",
  A: "left",
  ArrowRight: "right",
  d: "right",
  D: "right",
};

window.addEventListener("keydown", (event) => {
  if (event.key === " " && !running && event.target === document.body) {
    event.preventDefault();
    startGame();
    return;
  }
  const direction = KEY_DIRECTIONS[event.key];
  if (!direction) return;
  event.preventDefault();
  if (event.repeat) return;
  heldDirection = direction;
  holdStartedAt = performance.now();
  nextHoldStepAt = holdStartedAt + HOLD_DELAY_MS;
  stepPlayer(direction);
});

window.addEventListener("keyup", (event) => {
  if (KEY_DIRECTIONS[event.key] === heldDirection) heldDirection = null;
});
window.addEventListener("blur", () => {
  heldDirection = null;
});

app.querySelectorAll<HTMLButtonElement>("[data-direction]").forEach((button) => {
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (!running) startGame();
    stepPlayer(button.dataset.direction as Direction);
  });
});

startButton.addEventListener("click", startGame);
app.querySelector<HTMLButtonElement>(".restart-button")?.addEventListener("click", startGame);
updateHud();
draw(performance.now());

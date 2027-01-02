import { arcPath, polar, polylinePath } from './page-hero';

/**
 * The Robotics page's workbench (drawn by src/components/robot-arm.tsx): a
 * small planar arm the visitor drives to pick up a part and drop it in a tray.
 *
 * A shoulder and an elbow place the wrist, and the wrist keeps the gripper
 * pointing straight down, as a pick-and-place arm does. Everything here is
 * pure. Points are in the drawing's view box (ARM_WIDTH by ARM_HEIGHT, y
 * down); angles are in degrees, 0 to the right and clockwise on screen, as in
 * `polar()` from src/lib/page-hero.ts.
 */

export type XY = { x: number; y: number };

/**
 * Joint angles in degrees. `shoulder` is the upper arm's direction, kept in
 * (-270, 90] so that straight up (-90) is mid-range and a move from one side
 * to the other swings over the top, never through the table. `elbow` and
 * `wrist` are each turned from the link before, in (-180, 180].
 */
export type Pose = { shoulder: number; elbow: number; wrist: number };

/** Where each joint and the fingertips are. */
export type Arm = { shoulder: XY; elbow: XY; wrist: XY; tip: XY };

export const ARM_WIDTH = 320;
export const ARM_HEIGHT = 200;
export const SHOULDER: Readonly<XY> = { x: 160, y: 148 };
export const UPPER_ARM = 76;
export const FOREARM = 64;
/** From the wrist to the fingertips. */
export const HAND = 20;
/** The farthest and the nearest the wrist can be from the shoulder. */
export const MAX_REACH = UPPER_ARM + FOREARM;
export const MIN_REACH = Math.abs(UPPER_ARM - FOREARM);

export const FLOOR_Y = 180;
/** A part on the table has its centre this far above the floor. */
export const PART_HALF = 6;
export const NUT_RADIUS = 6.5;
export const MARGIN = 8;
/** Where the fingertips may be sent: inside the picture, and no lower than the middle of a part on the table. */
export const BOUNDS = { left: MARGIN, right: ARM_WIDTH - MARGIN, top: MARGIN, bottom: FLOOR_Y - PART_HALF };
export const PEDESTAL = { left: 144, right: 176 };
/** A part let go anywhere past the tray's near wall (`left`) lands in it. */
export const TRAY = { left: 236, right: 296, top: 160 };
/** How near the fingertips must be to a part to pick it up. Generous, for fingers on small screens. */
export const GRAB_RADIUS = 16;
/** Where each new part waits on the table, in turn. */
export const PART_SPOTS = [72, 40, 112, 204, 56, 96];
export const REST_TIP: Readonly<XY> = { x: 196, y: 104 };
/** How far one arrow key press moves the fingertips; BIG_STEP with Shift. */
export const STEP = 8;
export const BIG_STEP = 32;
/** The most parts drawn in the tray. */
export const TRAY_SHOWN = 5;

/** A move takes this long per degree its busiest joint turns, within MIN_MOVE_MS and MAX_MOVE_MS. */
export const MS_PER_DEGREE = 5;
export const MIN_MOVE_MS = 180;
export const MAX_MOVE_MS = 750;
/** Following a drag or a held key: the time constant of the approach, and the fastest a joint turns. */
export const FOLLOW_MS = 60;
export const FOLLOW_DEGREES_PER_MS = 0.5;
/** Following ends this near the target, in degrees. */
const FOLLOW_CLOSE = 0.2;

/** A target counts as reached when the fingertips stop less than this from it: too little to see. */
const REACH_TOLERANCE = 0.5;
const DEG = 180 / Math.PI;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Two decimals, and never -0, so paths and tests stay stable. */
function round2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function rounded(point: XY): XY {
  return { x: round2(point.x), y: round2(point.y) };
}

function toward(from: XY, length: number, degrees: number): XY {
  const radians = degrees / DEG;
  return { x: from.x + length * Math.cos(radians), y: from.y + length * Math.sin(radians) };
}

/** An angle in (-180, 180]. */
export function normalise(degrees: number): number {
  const turned = degrees % 360;
  if (turned > 180) return turned - 360;
  if (turned <= -180) return turned + 360;
  return turned;
}

/** A shoulder angle in (-270, 90]: straight up is in the middle of the range. */
export function shoulderAngle(degrees: number): number {
  return normalise(degrees + 90) - 90;
}

/** Forward kinematics: where the joints and the fingertips are for `pose`. */
export function forward(pose: Pose): Arm {
  const elbow = toward(SHOULDER, UPPER_ARM, pose.shoulder);
  const forearm = pose.shoulder + pose.elbow;
  const wrist = toward(elbow, FOREARM, forearm);
  const tip = toward(wrist, HAND, forearm + pose.wrist);
  return { shoulder: { ...SHOULDER }, elbow: rounded(elbow), wrist: rounded(wrist), tip: rounded(tip) };
}

/** Keeps a point where the fingertips may go. A coordinate that is not a number is taken from REST_TIP. */
export function clampToBounds(point: XY): XY {
  const x = Number.isFinite(point.x) ? point.x : REST_TIP.x;
  const y = Number.isFinite(point.y) ? point.y : REST_TIP.y;
  return rounded({ x: clamp(x, BOUNDS.left, BOUNDS.right), y: clamp(y, BOUNDS.top, BOUNDS.bottom) });
}

export type Reach = { pose: Pose; tip: XY; reached: boolean };

/** Of the two shoulder angles that put the wrist in the same place, the one whose elbow is higher on screen. */
function higherElbow(first: number, second: number): number {
  const a = shoulderAngle(first);
  const b = shoulderAngle(second);
  return Math.sin(b / DEG) < Math.sin(a / DEG) - 1e-9 ? b : a;
}

/**
 * Inverse kinematics: the pose that puts the fingertips on `target`, gripper
 * down and elbow up. A target outside BOUNDS is brought inside first. One out
 * of reach gets the arm stretched toward it, its wrist on the reach circle;
 * one too close to the shoulder gets the wrist lifted straight up, clear of
 * the base. `reached` says whether the fingertips got there.
 */
export function reach(target: XY): Reach {
  const goal = clampToBounds(target);
  const dx = goal.x - SHOULDER.x;
  const dy = goal.y - HAND - SHOULDER.y;
  const distance = Math.hypot(dx, dy);
  const span = clamp(distance, MIN_REACH, MAX_REACH);
  const heading = distance >= MIN_REACH ? Math.atan2(dy, dx) * DEG : -90;
  const cosine = (span * span + UPPER_ARM ** 2 - FOREARM ** 2) / (2 * span * UPPER_ARM);
  const bend = Math.acos(clamp(cosine, -1, 1)) * DEG;
  const shoulder = higherElbow(heading - bend, heading + bend);
  const elbow = toward(SHOULDER, UPPER_ARM, shoulder);
  const wrist = toward(SHOULDER, span, heading);
  const forearm = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) * DEG;
  const pose = { shoulder, elbow: normalise(forearm - shoulder), wrist: normalise(90 - forearm) };
  const { tip } = forward(pose);
  return { pose, tip, reached: Math.hypot(tip.x - goal.x, tip.y - goal.y) < REACH_TOLERANCE };
}

/** Eases a move in and out (cubic). */
export function ease(progress: number): number {
  if (!(progress > 0)) return 0;
  if (progress >= 1) return 1;
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
}

/** How far the busiest joint turns between two poses, in degrees. */
function turnBetween(from: Pose, to: Pose): number {
  return Math.max(Math.abs(to.shoulder - from.shoulder), Math.abs(to.elbow - from.elbow));
}

/**
 * The pose a share `t` of the way between two others. The shoulder and the
 * elbow turn together, and the wrist keeps the gripper pointing down. Turning
 * both evenly between two low poses would dip the fingers into the table, so
 * there they slide along its top instead.
 */
function poseBetween(from: Pose, to: Pose, t: number): Pose {
  const shoulder = from.shoulder + (to.shoulder - from.shoulder) * t;
  const elbow = from.elbow + (to.elbow - from.elbow) * t;
  const pose = { shoulder, elbow, wrist: normalise(90 - shoulder - elbow) };
  const { tip } = forward(pose);
  return tip.y > BOUNDS.bottom ? reach(tip).pose : pose;
}

/** The pose `progress` (0 to 1) of the way through an eased move; `to` itself at the end. */
export function blendPose(from: Pose, to: Pose, progress: number): Pose {
  if (progress >= 1) return to;
  return poseBetween(from, to, ease(progress));
}

/**
 * The pose `ms` later while following a target that may keep moving (a drag, a
 * held key): a share of what is left, no faster than FOLLOW_DEGREES_PER_MS.
 * Unlike an eased move it has no start to begin again at each new target.
 * `to` itself once it is there.
 */
export function followPose(from: Pose, to: Pose, ms: number): Pose {
  const turn = turnBetween(from, to);
  if (turn <= FOLLOW_CLOSE) return to;
  if (!(ms > 0)) return from;
  return poseBetween(from, to, Math.min(1 - Math.exp(-ms / FOLLOW_MS), (FOLLOW_DEGREES_PER_MS * ms) / turn));
}

/** How long a move takes, in milliseconds; 0 when there is nothing to move. */
export function moveMs(from: Pose, to: Pose): number {
  const turn = turnBetween(from, to);
  if (!(turn >= 0.05)) return 0;
  return Math.round(clamp(turn * MS_PER_DEGREE, MIN_MOVE_MS, MAX_MOVE_MS));
}

export type Box = { left: number; top: number; width: number; height: number };

/** A pointer position on the drawing, in view-box units; null while the drawing has no size. */
export function toViewBox(clientX: number, clientY: number, box: Box): XY | null {
  if (!(box.width > 0 && box.height > 0)) return null;
  return {
    x: ((clientX - box.left) / box.width) * ARM_WIDTH,
    y: ((clientY - box.top) / box.height) * ARM_HEIGHT,
  };
}

// --- The workbench: one part, a tray, and what the live line says ----------

export const OVER_PART_NOTE = 'Over the part. Grip to pick it up.';
export const OVER_TRAY_NOTE = 'Over the tray. Release to drop the part in.';
export const GRIPPED_NOTE = 'Got it. Now take it to the tray.';
export const MISSED_NOTE = 'Nothing between the fingers. Move over the part first.';
export const SET_DOWN_NOTE = 'Set down on the table.';
export const OUT_OF_REACH_NOTE = 'Out of reach. The arm stretches as far as it can.';
export const EDGE_NOTE = 'That is as far as it goes.';

/** The live line when a part lands in the tray. */
export function placedNote(count: number): string {
  const placed = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  if (placed === 1) return '1 part placed. Another one is waiting on the table.';
  if (placed > 0 && placed % 10 === 0) return `${placed} parts placed. Ready for the assembly line.`;
  return `${placed} parts placed.`;
}

export type Workcell = {
  /** Where the fingertips are going, or are. */
  tip: XY;
  pose: Pose;
  /** What the last click, tap or drag asked for, drawn as a marker; null after a key. */
  target: XY | null;
  /** False when the last click, tap or drag was out of reach. */
  reached: boolean;
  holding: boolean;
  /** The part's centre while it is not held. */
  part: XY;
  placed: number;
  /** Where the last placed part was let go: it falls into the tray from there. */
  droppedAt: XY | null;
  /** The live line; '' when there is nothing to say. */
  note: string;
  /** Counts what has been said, so the same words said again are announced again. */
  said: number;
};

/**
 * A click (or tap, or the end of a drag) works the gripper by itself on
 * arrival (`settle`); a drag under way and a key leave that to the visitor.
 */
export type AimSource = 'click' | 'drag' | 'key';

/** Where the part waits after `placed` parts have gone in the tray. */
export function partAt(placed: number): XY {
  return { x: PART_SPOTS[placed % PART_SPOTS.length], y: FLOOR_Y - PART_HALF };
}

export function startWorkcell(): Workcell {
  const { pose, tip } = reach(REST_TIP);
  return {
    tip,
    pose,
    target: null,
    reached: true,
    holding: false,
    part: partAt(0),
    placed: 0,
    droppedAt: null,
    note: '',
    said: 0,
  };
}

export function canGrip(tip: XY, part: XY): boolean {
  return Math.hypot(tip.x - part.x, tip.y - part.y) <= GRAB_RADIUS;
}

export function isOverTray(tip: XY): boolean {
  return tip.x >= TRAY.left;
}

function say(cell: Workcell, note: string): Workcell {
  return { ...cell, note, said: cell.said + 1 };
}

/** What the gripper can do where the fingers are: over the part, or over the tray with the part; else ''. */
function cueFor(cell: Workcell): string {
  if (!cell.holding && canGrip(cell.tip, cell.part)) return OVER_PART_NOTE;
  if (cell.holding && isOverTray(cell.tip)) return OVER_TRAY_NOTE;
  return '';
}

/** After a move: say the cue once when it becomes true, and clear the line when there is none. */
function withCue(cell: Workcell): Workcell {
  const cue = cueFor(cell);
  if (cue === cell.note) return cell;
  return cue === '' ? { ...cell, note: '' } : say(cell, cue);
}

/**
 * Sends the fingertips toward `target`. A click or a drag may ask for a point
 * out of reach (the arm stretches toward it and says so); a key never leaves
 * the reachable area, and says when it is at the edge, unless the same move
 * brought it over the part or the tray: that is said first. A click gets no
 * cue to grip or release, because it does that itself when the arm arrives;
 * one near the part goes to the part's centre, so the fingers close around it.
 * `held` is for a stream of events (a drag, a held-down key): the same words
 * are then said once, not at every event.
 */
export function aim(cell: Workcell, target: XY, by: AimSource, held = by === 'drag'): Workcell {
  const inside = clampToBounds(target);
  const bounded = by === 'click' && !cell.holding && canGrip(inside, cell.part) ? cell.part : inside;
  const result = reach(bounded);
  const moved: Workcell = {
    ...cell,
    pose: result.pose,
    tip: result.tip,
    target: by === 'key' ? null : bounded,
    reached: by === 'key' || result.reached,
  };
  const tell = (note: string) => (held && cell.note === note ? moved : say(moved, note));
  if (by === 'key') {
    const clipped = Math.abs(bounded.x - target.x) > 0.01 || Math.abs(bounded.y - target.y) > 0.01;
    const cue = cueFor(moved);
    const arrived = cue !== '' && cue !== cueFor(cell);
    if ((clipped || !result.reached) && !arrived) return tell(EDGE_NOTE);
  } else if (!result.reached) {
    return tell(OUT_OF_REACH_NOTE);
  }
  if (by === 'click') return { ...moved, note: '' };
  return withCue(moved);
}

/** One key press (`held` for its repeats) or arrow button: moves the fingertips by (dx, dy) from where they are going. */
export function nudge(cell: Workcell, dx: number, dy: number, held = false): Workcell {
  return aim(cell, { x: cell.tip.x + dx, y: cell.tip.y + dy }, 'key', held);
}

/** Where a part let go over the table comes to rest: under the fingers, but beside the pedestal and the tray's wall. */
export function restingX(x: number): number {
  const { left, right } = PEDESTAL;
  if (x > left - PART_HALF && x < right + PART_HALF) return x - left < right - x ? left - PART_HALF : right + PART_HALF;
  return clamp(x, BOUNDS.left, TRAY.left - PART_HALF);
}

function grip(cell: Workcell): Workcell {
  return canGrip(cell.tip, cell.part) ? say({ ...cell, holding: true }, GRIPPED_NOTE) : say(cell, MISSED_NOTE);
}

function release(cell: Workcell): Workcell {
  if (isOverTray(cell.tip)) {
    const placed = cell.placed + 1;
    return say({ ...cell, holding: false, placed, part: partAt(placed), droppedAt: cell.tip }, placedNote(placed));
  }
  const part = { x: restingX(cell.tip.x), y: FLOOR_Y - PART_HALF };
  return say({ ...cell, holding: false, part }, SET_DOWN_NOTE);
}

/** The Grip / Release button, Space and Enter. */
export function toggleGrip(cell: Workcell): Workcell {
  return cell.holding ? release(cell) : grip(cell);
}

/**
 * What a click or tap does once the arm gets there: picks up the part under
 * the fingers, or drops the part it holds over the tray. Otherwise nothing.
 */
export function settle(cell: Workcell): Workcell {
  if (!cell.holding && canGrip(cell.tip, cell.part)) return grip(cell);
  if (cell.holding && isOverTray(cell.tip)) return release(cell);
  return cell;
}

/** The pile in the tray, in the order it fills: three parts side by side, then two in the gaps above them. */
const PILE_Y = FLOOR_Y - NUT_RADIUS - 2;
const PILE: readonly XY[] = [
  { x: TRAY.left + 16, y: PILE_Y },
  { x: TRAY.left + 30, y: PILE_Y },
  { x: TRAY.left + 44, y: PILE_Y },
  { x: TRAY.left + 23, y: PILE_Y - 12 },
  { x: TRAY.left + 37, y: PILE_Y - 12 },
];

/** Where the placed parts are drawn in the tray (at most TRAY_SHOWN). */
export function trayParts(placed: number): XY[] {
  const count = Number.isFinite(placed) ? clamp(Math.floor(placed), 0, TRAY_SHOWN) : 0;
  return PILE.slice(0, count);
}

// --- Drawing ----------------------------------------------------------------

const FLOOR_ANGLE = Math.asin((FLOOR_Y - SHOULDER.y - HAND) / MAX_REACH) * DEG;

/** The farthest the fingertips reach: an arc over the table, from floor to floor. */
export const REACH_PATH = arcPath(SHOULDER.x, SHOULDER.y + HAND, MAX_REACH, 180 - FLOOR_ANGLE, 360 + FLOOR_ANGLE);
export const FLOOR_PATH = `M${MARGIN} ${FLOOR_Y} H${ARM_WIDTH - MARGIN}`;
export const PEDESTAL_PATH = `M${PEDESTAL.left} ${FLOOR_Y} L${PEDESTAL.left + 6} ${SHOULDER.y + 8} H${PEDESTAL.right - 6} L${PEDESTAL.right} ${FLOOR_Y} Z`;
export const TRAY_PATH = `M${TRAY.left} ${TRAY.top} L${TRAY.left + 5} ${FLOOR_Y - 1} H${TRAY.right - 5} L${TRAY.right} ${TRAY.top}`;
/** A hex nut centred on (0, 0). */
export const NUT_PATH = `${polylinePath(Array.from({ length: 6 }, (_, side) => polar(0, 0, NUT_RADIUS, 30 + side * 60)))} Z`;

/** The upper arm and the forearm as one line. */
export function linkPath(arm: Arm): string {
  return polylinePath([
    [arm.shoulder.x, arm.shoulder.y],
    [arm.elbow.x, arm.elbow.y],
    [arm.wrist.x, arm.wrist.y],
  ]);
}

const PALM = 8;
const FINGER_OPEN = 10;
const FINGER_CLOSED = 6.5;
const FINGER_PAST = 3;

/** The hand hanging from the wrist: a palm and two fingers either side of the tip, closed around a held part. */
export function gripperPath(tip: XY, closed: boolean): string {
  const spread = closed ? FINGER_CLOSED : FINGER_OPEN;
  const x = round2(tip.x);
  const top = round2(tip.y - HAND);
  const palm = round2(tip.y - HAND + PALM);
  const end = round2(tip.y + FINGER_PAST);
  const left = round2(tip.x - spread);
  const right = round2(tip.x + spread);
  return `M${x} ${top} V${palm} M${left} ${palm} H${right} M${left} ${palm} V${end} M${right} ${palm} V${end}`;
}

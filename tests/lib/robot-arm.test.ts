import { describe, expect, test } from '@rstest/core';
import {
  BIG_STEP,
  BOUNDS,
  EDGE_NOTE,
  FLOOR_Y,
  GRIPPED_NOTE,
  HAND,
  MAX_MOVE_MS,
  MAX_REACH,
  MIN_MOVE_MS,
  MIN_REACH,
  MISSED_NOTE,
  NUT_RADIUS,
  OUT_OF_REACH_NOTE,
  OVER_PART_NOTE,
  OVER_TRAY_NOTE,
  PART_HALF,
  PART_SPOTS,
  PEDESTAL,
  REACH_PATH,
  REST_TIP,
  SET_DOWN_NOTE,
  SHOULDER,
  STEP,
  TRAY,
  TRAY_SHOWN,
  aim,
  blendPose,
  ease,
  followPose,
  forward,
  gripperPath,
  isOverTray,
  moveMs,
  normalise,
  nudge,
  partAt,
  placedNote,
  reach,
  restingX,
  settle,
  shoulderAngle,
  startWorkcell,
  toViewBox,
  toggleGrip,
  trayParts,
  type XY,
} from '../../src/lib/robot-arm';

const ON_TABLE = FLOOR_Y - PART_HALF;
const PART = { x: PART_SPOTS[0], y: ON_TABLE };
const TRAY_SPOT = { x: 266, y: 150 };

function distance(a: XY, b: XY): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** How far the wrist for a fingertip target is from the shoulder. */
function wristDistance(target: XY): number {
  return Math.hypot(target.x - SHOULDER.x, target.y - HAND - SHOULDER.y);
}

/** The other elbow that puts the wrist in the same place: mirrored across the line from the shoulder to the wrist. */
function mirrored(elbow: XY, wrist: XY): XY {
  const dx = wrist.x - SHOULDER.x;
  const dy = wrist.y - SHOULDER.y;
  const along = ((elbow.x - SHOULDER.x) * dx + (elbow.y - SHOULDER.y) * dy) / (dx * dx + dy * dy);
  const foot = { x: SHOULDER.x + along * dx, y: SHOULDER.y + along * dy };
  return { x: 2 * foot.x - elbow.x, y: 2 * foot.y - elbow.y };
}

const GRID: XY[] = [];
for (let x = BOUNDS.left; x <= BOUNDS.right; x += 16) {
  for (let y = BOUNDS.top; y <= BOUNDS.bottom; y += 14) GRID.push({ x, y });
}

function holdingPart() {
  return settle(aim(startWorkcell(), PART, 'click'));
}

describe('angles', () => {
  test('normalise keeps an angle in (-180, 180]', () => {
    expect(normalise(190)).toBeCloseTo(-170);
    expect(normalise(-190)).toBeCloseTo(170);
    expect(normalise(-180)).toBeCloseTo(180);
    expect(normalise(540)).toBeCloseTo(180);
    expect(normalise(45)).toBeCloseTo(45);
  });

  test('shoulderAngle keeps straight up in the middle of (-270, 90]', () => {
    expect(shoulderAngle(177.5)).toBeCloseTo(-182.5);
    expect(shoulderAngle(90)).toBeCloseTo(90);
    expect(shoulderAngle(-270)).toBeCloseTo(90);
    expect(shoulderAngle(-90)).toBeCloseTo(-90);
  });
});

describe('forward', () => {
  test('lays a straight arm out to the right', () => {
    const arm = forward({ shoulder: 0, elbow: 0, wrist: 0 });
    expect(arm.shoulder).toEqual({ x: 160, y: 148 });
    expect(arm.elbow).toEqual({ x: 236, y: 148 });
    expect(arm.wrist).toEqual({ x: 300, y: 148 });
    expect(arm.tip).toEqual({ x: 320, y: 148 });
  });

  test('the starting pose holds the fingertips at rest', () => {
    expect(distance(forward(startWorkcell().pose).tip, REST_TIP)).toBeLessThan(0.02);
  });
});

describe('reach', () => {
  test('puts the fingertips on every target in reach, with the gripper straight down', () => {
    let reached = 0;
    for (const target of GRID) {
      const result = reach(target);
      const d = wristDistance(target);
      if (d < MAX_REACH - 0.5 && d > MIN_REACH + 0.5) expect(result.reached).toBe(true);
      if (d > MAX_REACH + 0.5 || d < MIN_REACH - 0.5) expect(result.reached).toBe(false);
      if (!result.reached) continue;
      reached += 1;
      const arm = forward(result.pose);
      // A target a hair past the reach counts as reached; the fingertips stop short by just that much.
      const short = Math.max(0, d - MAX_REACH);
      expect(Math.abs(distance(arm.tip, target) - short)).toBeLessThan(0.02);
      expect(Math.abs(arm.wrist.x - arm.tip.x)).toBeLessThan(0.02);
      expect(arm.tip.y - arm.wrist.y).toBeCloseTo(HAND, 1);
    }
    expect(reached).toBeGreaterThan(100);
  });

  test('keeps the elbow up: of the two elbows that reach a wrist, it takes the higher', () => {
    for (const target of GRID) {
      const d = wristDistance(target);
      if (!(d > MIN_REACH + 1 && d < MAX_REACH - 1)) continue;
      const arm = forward(reach(target).pose);
      expect(arm.elbow.y).toBeLessThanOrEqual(mirrored(arm.elbow, arm.wrist).y + 0.02);
    }
  });

  test('keeps the shoulder in (-270, 90] and the other joints in (-180, 180]', () => {
    for (const target of GRID) {
      const { pose } = reach(target);
      expect(pose.shoulder).toBeGreaterThan(-270);
      expect(pose.shoulder).toBeLessThanOrEqual(90);
      for (const angle of [pose.elbow, pose.wrist]) {
        expect(angle).toBeGreaterThan(-180);
        expect(angle).toBeLessThanOrEqual(180);
      }
    }
  });

  test('stretches toward a target out of reach and stops on the reach arc', () => {
    const goal = { x: 12, y: 12 };
    const result = reach(goal);
    expect(result.reached).toBe(false);
    const centre = { x: SHOULDER.x, y: SHOULDER.y + HAND };
    expect(distance(result.tip, centre)).toBeCloseTo(MAX_REACH, 1);
    const towardTip = Math.atan2(result.tip.y - centre.y, result.tip.x - centre.x);
    const towardGoal = Math.atan2(goal.y - centre.y, goal.x - centre.x);
    expect(towardTip).toBeCloseTo(towardGoal, 2);
  });

  test('lifts the wrist clear of the base for a target too close to the shoulder', () => {
    const result = reach({ x: SHOULDER.x, y: SHOULDER.y + HAND });
    expect(result.reached).toBe(false);
    const arm = forward(result.pose);
    expect(distance(arm.wrist, SHOULDER)).toBeCloseTo(MIN_REACH, 1);
    expect(arm.wrist.y).toBeLessThan(SHOULDER.y);
  });

  test('never sends the fingers into the table or out of the picture', () => {
    const low = reach({ x: 100, y: 400 });
    expect(low.reached).toBe(true);
    expect(low.tip.y).toBeCloseTo(BOUNDS.bottom, 1);
    expect(reach({ x: -50, y: ON_TABLE }).tip.x).toBeGreaterThanOrEqual(BOUNDS.left);
  });

  test('takes a coordinate that is not a number from the rest position', () => {
    const result = reach({ x: Number.NaN, y: Number.POSITIVE_INFINITY });
    expect(result.reached).toBe(true);
    expect(distance(result.tip, REST_TIP)).toBeLessThan(0.02);
  });
});

describe('moves', () => {
  const left = reach({ x: 44, y: ON_TABLE }).pose;
  const right = reach({ x: 296, y: ON_TABLE }).pose;

  test('ease starts at 0, ends at 1 and passes the middle at the middle', () => {
    expect(ease(0)).toBe(0);
    expect(ease(Number.NaN)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(ease(0.25)).toBeLessThan(ease(0.75));
  });

  test('blendPose starts where the arm is and ends exactly where it is going', () => {
    expect(distance(forward(blendPose(left, right, 0)).tip, forward(left).tip)).toBeLessThan(0.02);
    expect(blendPose(left, right, 1)).toBe(right);
  });

  test('swings over the top from one side of the table to the other, gripper down all the way', () => {
    for (const [from, to] of [[left, right], [right, left]]) {
      for (let step = 0; step <= 10; step++) {
        const arm = forward(blendPose(from, to, step / 10));
        expect(arm.elbow.y).toBeLessThan(SHOULDER.y);
        expect(Math.abs(arm.wrist.x - arm.tip.x)).toBeLessThan(0.02);
      }
    }
  });

  test('keeps the fingers above the table on a move along it', () => {
    for (const side of [[24, 40, 72, 112, 138], [182, 204, 286, 296]]) {
      for (const fromX of side) {
        for (const toX of side) {
          const from = reach({ x: fromX, y: ON_TABLE }).pose;
          const to = reach({ x: toX, y: ON_TABLE }).pose;
          for (let step = 0; step <= 20; step++) {
            const arm = forward(blendPose(from, to, step / 20));
            expect(arm.tip.y).toBeLessThanOrEqual(ON_TABLE + 0.02);
            expect(Math.abs(arm.wrist.x - arm.tip.x)).toBeLessThan(0.02);
          }
        }
      }
    }
  });

  test('followPose closes in on its target, above the table, and ends exactly on it', () => {
    const near = reach({ x: 138, y: ON_TABLE }).pose;
    const far = reach({ x: 24, y: ON_TABLE }).pose;
    for (const [from, to] of [[near, far], [far, near], [left, right]]) {
      let pose = from;
      let frames = 0;
      while (pose !== to && frames < 200) {
        pose = followPose(pose, to, 16);
        expect(forward(pose).tip.y).toBeLessThanOrEqual(ON_TABLE + 0.02);
        frames += 1;
      }
      expect(pose).toBe(to);
      expect(frames).toBeGreaterThan(5);
    }
  });

  test('followPose stays put while no time has passed', () => {
    expect(followPose(left, right, 0)).toBe(left);
    expect(followPose(left, right, Number.NaN)).toBe(left);
    expect(followPose(left, left, 0)).toBe(left);
  });

  test('moveMs is 0 for no move and bounded otherwise', () => {
    expect(moveMs(left, left)).toBe(0);
    expect(moveMs(left, right)).toBeLessThanOrEqual(MAX_MOVE_MS);
    expect(moveMs(left, right)).toBeGreaterThan(MIN_MOVE_MS);
    const nearby = reach({ x: 45, y: ON_TABLE }).pose;
    expect(moveMs(left, nearby)).toBe(MIN_MOVE_MS);
  });

  test('toViewBox maps the drawing on screen to the view box, and gives up while it has no size', () => {
    const box = { left: 10, top: 20, width: 640, height: 400 };
    expect(toViewBox(10, 20, box)).toEqual({ x: 0, y: 0 });
    expect(toViewBox(650, 420, box)).toEqual({ x: 320, y: 200 });
    expect(toViewBox(330, 220, box)).toEqual({ x: 160, y: 100 });
    expect(toViewBox(5, 5, { left: 0, top: 0, width: 0, height: 0 })).toBeNull();
  });
});

describe('the workbench', () => {
  test('starts at rest with a part waiting and nothing said', () => {
    const cell = startWorkcell();
    expect(cell).toMatchObject({ holding: false, placed: 0, note: '', said: 0, target: null, part: PART });
  });

  test('every part spot is on the table, in reach, and clear of the pedestal and the tray', () => {
    for (const x of PART_SPOTS) {
      expect(reach({ x, y: ON_TABLE }).reached).toBe(true);
      expect(x + PART_HALF < PEDESTAL.left || x - PART_HALF > PEDESTAL.right).toBe(true);
      expect(x + PART_HALF).toBeLessThan(TRAY.left);
    }
  });

  test('the tray is in reach', () => {
    expect(reach(TRAY_SPOT).reached).toBe(true);
    expect(isOverTray(TRAY_SPOT)).toBe(true);
    expect(reach({ x: (TRAY.left + TRAY.right) / 2, y: ON_TABLE }).reached).toBe(true);
  });

  test('a click on the part puts the fingers on it, and picks it up on arrival', () => {
    const over = aim(startWorkcell(), PART, 'click');
    expect(distance(over.tip, PART)).toBeLessThan(0.02);
    // No cue to grip: a click does that by itself.
    expect(over).toMatchObject({ holding: false, note: '', target: PART, reached: true });
    const held = settle(over);
    expect(held).toMatchObject({ holding: true, note: GRIPPED_NOTE, said: over.said + 1 });
  });

  test('carried over the tray and let go, the part is counted and a new one waits', () => {
    const over = aim(holdingPart(), TRAY_SPOT, 'click');
    expect(over.note).toBe('');
    const placed = settle(over);
    expect(placed).toMatchObject({
      holding: false,
      placed: 1,
      part: partAt(1),
      droppedAt: over.tip,
      note: placedNote(1),
    });
    expect(partAt(1)).toEqual({ x: PART_SPOTS[1], y: ON_TABLE });
    // Release does the same as arriving there after a click.
    expect(toggleGrip(over)).toEqual(placed);
  });

  test('a click elsewhere carries the part along', () => {
    const carried = aim(holdingPart(), { x: 120, y: 90 }, 'click');
    expect(carried.holding).toBe(true);
    expect(settle(carried)).toBe(carried);
  });

  test('let go over the table, the part lands under the fingers, beside the pedestal rather than on it', () => {
    const dropped = toggleGrip(aim(holdingPart(), { x: 100, y: 60 }, 'click'));
    expect(dropped).toMatchObject({ holding: false, placed: 0, note: SET_DOWN_NOTE, part: { x: 100, y: ON_TABLE } });
    const beside = toggleGrip(aim(holdingPart(), { x: 150, y: 60 }, 'click'));
    expect(beside.part).toEqual({ x: PEDESTAL.left - PART_HALF, y: ON_TABLE });
    expect(reach(beside.part).reached).toBe(true);
    expect(restingX(170)).toBe(PEDESTAL.right + PART_HALF);
  });

  test('gripping away from the part says so, again on every try', () => {
    const first = toggleGrip(startWorkcell());
    expect(first).toMatchObject({ holding: false, note: MISSED_NOTE, said: 1 });
    expect(toggleGrip(first).said).toBe(2);
  });

  test('a click out of reach stretches toward it and says so', () => {
    const far = aim(startWorkcell(), { x: 12, y: 12 }, 'click');
    expect(far).toMatchObject({ reached: false, note: OUT_OF_REACH_NOTE, target: { x: 12, y: 12 } });
  });

  test('keys move the fingertips by a step, leave no marker, and stop at the edge', () => {
    const moved = nudge(startWorkcell(), STEP, 0);
    expect(distance(moved.tip, { x: REST_TIP.x + STEP, y: REST_TIP.y })).toBeLessThan(0.02);
    expect(moved).toMatchObject({ target: null, reached: true, note: '' });

    let cell = startWorkcell();
    for (let press = 0; press < 3; press++) cell = nudge(cell, 0, BIG_STEP);
    expect(cell.tip.y).toBeCloseTo(BOUNDS.bottom, 1);
    expect(cell.note).toBe(EDGE_NOTE);
    for (let press = 0; press < 6; press++) cell = nudge(cell, BIG_STEP, 0);
    expect(cell.note).toBe(EDGE_NOTE);
    expect(cell.tip.x).toBeLessThan(BOUNDS.right);
    expect(reach(cell.tip).reached).toBe(true);
  });

  test('says a cue once while it stays true, and clears it when it no longer is', () => {
    expect(aim(holdingPart(), TRAY_SPOT, 'drag').note).toBe(OVER_TRAY_NOTE);
    const over = aim(startWorkcell(), PART, 'drag');
    const still = nudge(over, -STEP, 0);
    expect(still.note).toBe(OVER_PART_NOTE);
    expect(still.said).toBe(over.said);
    const away = nudge(still, 0, -BIG_STEP);
    expect(away.note).toBe('');
  });

  test('a key that arrives over the part at the edge says the part first, then the edge', () => {
    const above = aim(startWorkcell(), { x: PART.x, y: ON_TABLE - 22 }, 'drag');
    expect(above.note).toBe('');
    const over = nudge(above, 0, BIG_STEP);
    expect(over.tip.y).toBeCloseTo(ON_TABLE, 1);
    expect(over.note).toBe(OVER_PART_NOTE);
    expect(nudge(over, 0, BIG_STEP).note).toBe(EDGE_NOTE);
  });

  test('a drag out of reach and a held key at the edge say so once; a new press says it again', () => {
    const far = aim(startWorkcell(), { x: 12, y: 12 }, 'drag');
    expect(far.note).toBe(OUT_OF_REACH_NOTE);
    const farther = aim(far, { x: 10, y: 10 }, 'drag');
    expect(farther).toMatchObject({ note: OUT_OF_REACH_NOTE, said: far.said, target: { x: 10, y: 10 } });

    const low = aim(startWorkcell(), { x: 204, y: ON_TABLE }, 'drag');
    const edge = nudge(low, 0, STEP);
    expect(edge.note).toBe(EDGE_NOTE);
    expect(nudge(edge, 0, STEP, true).said).toBe(edge.said);
    expect(nudge(edge, 0, STEP).said).toBe(edge.said + 1);
  });

  test('a click near the part goes to its centre; with a part in hand it goes where it was asked', () => {
    const beside = { x: PART.x + 9, y: ON_TABLE - 6 };
    expect(distance(aim(startWorkcell(), beside, 'click').tip, PART)).toBeLessThan(0.02);
    expect(distance(aim(holdingPart(), beside, 'click').tip, beside)).toBeLessThan(0.02);
  });

  test('a part let go just before the tray rests beside its wall', () => {
    expect(restingX(TRAY.left - 1)).toBe(TRAY.left - PART_HALF);
    expect(restingX(210)).toBe(210);
  });

  test('placedNote counts the parts and marks every tenth', () => {
    expect(placedNote(1)).toBe('1 part placed. Another one is waiting on the table.');
    expect(placedNote(2)).toBe('2 parts placed.');
    expect(placedNote(10)).toBe('10 parts placed. Ready for the assembly line.');
    expect(placedNote(Number.NaN)).toBe('0 parts placed.');
  });

  test('trayParts draws at most TRAY_SHOWN parts, inside the tray', () => {
    expect(trayParts(0)).toEqual([]);
    expect(trayParts(3)).toHaveLength(3);
    expect(trayParts(40)).toHaveLength(TRAY_SHOWN);
    for (const spot of trayParts(40)) {
      expect(spot.x).toBeGreaterThan(TRAY.left);
      expect(spot.x).toBeLessThan(TRAY.right);
    }
  });

  test('the parts piled in the tray do not overlap', () => {
    const pile = trayParts(TRAY_SHOWN);
    const acrossFlats = NUT_RADIUS * Math.sqrt(3);
    pile.forEach((spot, index) => {
      for (const other of pile.slice(index + 1)) expect(distance(spot, other)).toBeGreaterThan(acrossFlats);
    });
  });
});

describe('drawing', () => {
  test('the reach arc starts and ends on the floor, either side of the shoulder', () => {
    const numbers = REACH_PATH.split(/[^0-9.-]+/).filter(Boolean).map(Number);
    const [startX, startY] = numbers;
    const [endX, endY] = numbers.slice(-2);
    expect(Math.abs(startY - FLOOR_Y)).toBeLessThan(0.5);
    expect(Math.abs(endY - FLOOR_Y)).toBeLessThan(0.5);
    expect(startX).toBeLessThan(SHOULDER.x);
    expect(endX).toBeGreaterThan(SHOULDER.x);
  });

  test('the gripper closes around a held part', () => {
    // An x follows M (then a y) and H (alone); the number after V is a y.
    const extent = (d: string) => {
      const xs = [...d.matchAll(/[MH](-?[\d.]+)/g)].map((match) => Number(match[1]));
      return { left: Math.min(...xs), right: Math.max(...xs) };
    };
    const open = extent(gripperPath(PART, false));
    const closed = extent(gripperPath(PART, true));
    for (const { left, right } of [open, closed]) expect((left + right) / 2).toBeCloseTo(PART.x);
    expect(open.right - open.left).toBeCloseTo(20);
    expect(closed.right - closed.left).toBeCloseTo(13);
    // Closed, the fingers rest against the nut's flat sides rather than cutting into it.
    expect(closed.right - closed.left).toBeGreaterThan(NUT_RADIUS * Math.sqrt(3));
  });
});

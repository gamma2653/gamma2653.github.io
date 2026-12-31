/**
 * The Software page's puzzle: small logic circuits whose switches the visitor
 * flips until the lamp lights. Everything here is pure: the levels, how a
 * signal passes through the gates, where the traces run, and the game's state.
 * `CircuitPuzzle` (src/components/circuit-puzzle.tsx) draws it.
 */
import { polylinePath, type Point } from './page-hero';

export type GateKind = 'AND' | 'OR' | 'NOT' | 'XOR' | 'NAND' | 'NOR';

/** What each gate does, shown under the levels that use it. */
export const GATE_RULES: Record<GateKind, string> = {
  AND: 'on when both inputs are on.',
  OR: 'on when at least one input is on.',
  NOT: 'on when its input is off.',
  XOR: 'on when exactly one input is on.',
  NAND: 'off only when both inputs are on.',
  NOR: 'on only when both inputs are off.',
};

/** A wire into a gate: the id of the switch or gate it comes from, and the x of the channel it turns in. */
export type Pin = readonly [source: string, via: number];

export type Gate = {
  /** `G1`, `G2`...: numbered column by column, top to bottom. */
  id: string;
  kind: GateKind;
  /** The gate's centre. */
  x: number;
  y: number;
  /** One pin for NOT, two for the others, top first. */
  from: readonly Pin[];
};

export type CircuitLevel = {
  name: string;
  /** The switches, top to bottom. */
  inputs: readonly { id: string; y: number }[];
  /** Every gate comes after the gates it reads. The last one drives the lamp. */
  gates: readonly Gate[];
};

// --- The drawing's measures, in view-box units ------------------------------

export const BOARD_WIDTH = 320;
export const BOARD_HEIGHT = 200;
export const GATE_WIDTH = 44;
export const GATE_HEIGHT = 32;
/** Traces start here, under the switch buttons. */
export const INPUT_X = 20;
export const LAMP_X = 300;
export const LAMP_RADIUS = 12;
/** How far a gate's two pins sit above and below its centre. */
const PIN_OFFSET = 8;
/** How much of a trace's corner is cut at 45 degrees. */
const CORNER = 4;

/** How long a signal takes through one trace and the gate behind it. */
export const STEP_MS = 280;

export const LEVELS: readonly CircuitLevel[] = [
  {
    name: 'Both hands',
    inputs: [
      { id: 'A', y: 60 },
      { id: 'B', y: 140 },
    ],
    gates: [{ id: 'G1', kind: 'AND', x: 180, y: 100, from: [['A', 100], ['B', 100]] }],
  },
  {
    name: 'Say no',
    inputs: [
      { id: 'A', y: 60 },
      { id: 'B', y: 140 },
    ],
    gates: [
      { id: 'G1', kind: 'NOT', x: 110, y: 140, from: [['B', 70]] },
      { id: 'G2', kind: 'AND', x: 180, y: 100, from: [['A', 145], ['G1', 145]] },
    ],
  },
  {
    name: 'Odd one out',
    inputs: [
      { id: 'A', y: 40 },
      { id: 'B', y: 100 },
      { id: 'C', y: 160 },
    ],
    gates: [
      { id: 'G1', kind: 'XOR', x: 110, y: 70, from: [['A', 70], ['B', 70]] },
      { id: 'G2', kind: 'AND', x: 110, y: 130, from: [['B', 70], ['C', 70]] },
      { id: 'G3', kind: 'AND', x: 180, y: 100, from: [['G1', 145], ['G2', 145]] },
    ],
  },
  {
    name: 'Not all at once',
    inputs: [
      { id: 'A', y: 40 },
      { id: 'B', y: 100 },
      { id: 'C', y: 160 },
    ],
    gates: [
      { id: 'G1', kind: 'OR', x: 110, y: 70, from: [['A', 70], ['B', 70]] },
      { id: 'G2', kind: 'NAND', x: 110, y: 130, from: [['B', 70], ['C', 70]] },
      { id: 'G3', kind: 'AND', x: 180, y: 100, from: [['G1', 145], ['G2', 145]] },
      { id: 'G4', kind: 'AND', x: 250, y: 108, from: [['G3', 215], ['C', 215]] },
    ],
  },
  {
    name: 'The power of nothing',
    inputs: [
      { id: 'A', y: 25 },
      { id: 'B', y: 75 },
      { id: 'C', y: 125 },
      { id: 'D', y: 175 },
    ],
    gates: [
      { id: 'G1', kind: 'XOR', x: 110, y: 50, from: [['A', 70], ['B', 70]] },
      { id: 'G2', kind: 'NOR', x: 110, y: 100, from: [['B', 70], ['C', 70]] },
      { id: 'G3', kind: 'XOR', x: 110, y: 150, from: [['C', 70], ['D', 70]] },
      { id: 'G4', kind: 'NAND', x: 180, y: 75, from: [['G1', 145], ['G2', 145]] },
      { id: 'G5', kind: 'XOR', x: 180, y: 125, from: [['G2', 145], ['G3', 145]] },
      { id: 'G6', kind: 'NOR', x: 250, y: 100, from: [['G4', 215], ['G5', 215]] },
    ],
  },
  {
    name: 'Crossed wires',
    inputs: [
      { id: 'A', y: 25 },
      { id: 'B', y: 75 },
      { id: 'C', y: 125 },
      { id: 'D', y: 175 },
    ],
    gates: [
      { id: 'G1', kind: 'AND', x: 110, y: 50, from: [['A', 76], ['C', 64]] },
      { id: 'G2', kind: 'XOR', x: 110, y: 100, from: [['B', 76], ['C', 64]] },
      { id: 'G3', kind: 'XOR', x: 110, y: 150, from: [['B', 76], ['D', 76]] },
      { id: 'G4', kind: 'NAND', x: 180, y: 75, from: [['G1', 145], ['G2', 145]] },
      { id: 'G5', kind: 'NAND', x: 180, y: 125, from: [['G2', 145], ['G3', 145]] },
      { id: 'G6', kind: 'NOR', x: 250, y: 100, from: [['G4', 215], ['G5', 215]] },
    ],
  },
];

// --- Signals ----------------------------------------------------------------

/** On or off for every switch and gate of a level, by id. */
export type Signals = Record<string, boolean>;

/** What a gate puts out. NOT reads its first input only. */
export function gateOutput(kind: GateKind, inputs: readonly boolean[]): boolean {
  const [a = false, b = false] = inputs;
  switch (kind) {
    case 'AND':
      return a && b;
    case 'OR':
      return a || b;
    case 'NOT':
      return !a;
    case 'XOR':
      return a !== b;
    case 'NAND':
      return !(a && b);
    case 'NOR':
      return !(a || b);
  }
}

/** Runs the switches' positions through the gates. */
export function signalsFor(level: CircuitLevel, switches: readonly boolean[]): Signals {
  const signals: Signals = {};
  level.inputs.forEach(({ id }, index) => {
    signals[id] = switches[index] ?? false;
  });
  for (const gate of level.gates) {
    signals[gate.id] = gateOutput(
      gate.kind,
      gate.from.map(([source]) => signals[source]),
    );
  }
  return signals;
}

/** The gate that drives the lamp. */
export function lampGate(level: CircuitLevel): Gate {
  return level.gates[level.gates.length - 1];
}

export function lampLit(level: CircuitLevel, switches: readonly boolean[]): boolean {
  return signalsFor(level, switches)[lampGate(level).id];
}

/** Every way of setting the switches that lights the lamp. */
export function solutions(level: CircuitLevel): boolean[][] {
  const found: boolean[][] = [];
  for (let bits = 0; bits < 2 ** level.inputs.length; bits += 1) {
    const switches = level.inputs.map((_, index) => Math.floor(bits / 2 ** index) % 2 === 1);
    if (lampLit(level, switches)) found.push(switches);
  }
  return found;
}

/** The fewest flips that light the lamp, starting with every switch off. */
export function fewestFlips(level: CircuitLevel): number {
  return Math.min(...solutions(level).map((switches) => switches.filter(Boolean).length));
}

/** How many gates a signal has passed when it leaves each switch (0) or gate. */
export function depths(level: CircuitLevel): Record<string, number> {
  const found: Record<string, number> = {};
  for (const { id } of level.inputs) found[id] = 0;
  for (const gate of level.gates) {
    found[gate.id] = 1 + Math.max(...gate.from.map(([source]) => found[source]));
  }
  return found;
}

/** When a flip's signal reaches the lamp, in milliseconds. */
export function lampDelay(level: CircuitLevel): number {
  return (depths(level)[lampGate(level).id] + 1) * STEP_MS;
}

// --- Traces -----------------------------------------------------------------

export type Wire = {
  id: string;
  /** The switch or gate whose signal it carries. */
  source: string;
  points: Point[];
  path: string;
  /** When a flip's signal sets off along it, in milliseconds. */
  delay: number;
};

/** A trace from one point to another: along, up or down the channel at `via`, and along, with 45 degree corners. */
export function route(from: Point, to: Point, via: number): Point[] {
  const rise = to[1] - from[1];
  if (rise === 0) return [from, to];
  const corner = Math.min(CORNER, Math.abs(rise) / 2);
  const direction = Math.sign(rise);
  return [
    from,
    [via - corner, from[1]],
    [via, from[1] + direction * corner],
    [via, to[1] - direction * corner],
    [via + corner, to[1]],
    to,
  ];
}

/** Where a switch's or gate's signal leaves it. */
function outputPoint(level: CircuitLevel, id: string): Point {
  const input = level.inputs.find((each) => each.id === id);
  if (input) return [INPUT_X, input.y];
  const gate = level.gates.find((each) => each.id === id);
  if (!gate) throw new RangeError(`No switch or gate is called ${id}.`);
  return [gate.x + GATE_WIDTH / 2, gate.y];
}

/** The y of a gate's pin: one pin sits in the middle, two sit either side of it. */
function pinY(gate: Gate, index: number): number {
  if (gate.from.length === 1) return gate.y;
  return gate.y + (index === 0 ? -PIN_OFFSET : PIN_OFFSET);
}

/** Every trace of a level, the lamp's last. */
export function wires(level: CircuitLevel): Wire[] {
  const depth = depths(level);
  const wire = (id: string, source: string, points: Point[]): Wire => ({
    id,
    source,
    points,
    path: polylinePath(points),
    delay: depth[source] * STEP_MS,
  });
  const all = level.gates.flatMap((gate) =>
    gate.from.map(([source, via], index) =>
      wire(
        `${gate.id}-${index}`,
        source,
        route(outputPoint(level, source), [gate.x - GATE_WIDTH / 2, pinY(gate, index)], via),
      ),
    ),
  );
  const last = lampGate(level);
  all.push(wire('lamp', last.id, [outputPoint(level, last.id), [LAMP_X - LAMP_RADIUS, last.y]]));
  return all;
}

/** The point where two traces from one source part. */
function partingPoint(a: readonly Point[], b: readonly Point[]): Point {
  const [from] = a;
  // A straight trace has no corner: the other one leaves it at its own.
  if (a.length === 2) return b.length === 2 ? from : b[1];
  if (b.length === 2) return a[1];
  const sameChannel = a[2][0] === b[2][0];
  const sameDirection = Math.sign(a[2][1] - from[1]) === Math.sign(b[2][1] - from[1]);
  if (!sameChannel) return a[1][0] < b[1][0] ? a[1] : b[1];
  if (!sameDirection) return a[1];
  // Both turn the same way: they part where the shorter one leaves the channel.
  return Math.abs(a[3][1] - from[1]) < Math.abs(b[3][1] - from[1]) ? a[3] : b[3];
}

export type Junction = { source: string; x: number; y: number; delay: number };

/** A dot wherever a trace splits, so that a split is never taken for a crossing. */
export function junctions(level: CircuitLevel): Junction[] {
  const all = wires(level);
  const found: Junction[] = [];
  all.forEach((wire, index) => {
    for (const other of all.slice(index + 1)) {
      if (other.source !== wire.source) continue;
      const [x, y] = partingPoint(wire.points, other.points);
      if (!found.some((dot) => dot.x === x && dot.y === y)) {
        found.push({ source: wire.source, x, y, delay: wire.delay + STEP_MS / 2 });
      }
    }
  });
  return found;
}

// --- Words ------------------------------------------------------------------

function sourceName(id: string): string {
  return id.startsWith('G') ? `gate ${id.slice(1)}` : `switch ${id}`;
}

/** The drawing in words: what each gate reads and whether it is on, then the lamp. */
export function circuitInWords(level: CircuitLevel, signals: Signals): string[] {
  const lines = level.gates.map(({ id, kind, from }) => {
    const sources = from.map(([source]) => sourceName(source)).join(' and ');
    return `Gate ${id.slice(1)} (${kind}) reads ${sources}. It is ${signals[id] ? 'on' : 'off'}.`;
  });
  const last = lampGate(level).id;
  lines.push(`The lamp follows ${sourceName(last)}. It is ${signals[last] ? 'lit' : 'dark'}.`);
  return lines;
}

/** The kinds of gate a level uses, in the order they appear. */
export function gateKinds(level: CircuitLevel): GateKind[] {
  return [...new Set(level.gates.map((gate) => gate.kind))];
}

/** Said when the lamp lights. */
export function solvedNote(flips: number, fewest: number): string {
  const count = `${flips} ${flips === 1 ? 'flip' : 'flips'}`;
  return flips <= fewest
    ? `Solved in ${count}, the fewest it takes.`
    : `Solved in ${count}. It can be done in ${fewest}.`;
}

// --- The game ---------------------------------------------------------------

export type Game = {
  /** Index in `LEVELS`. */
  level: number;
  /** The switches, in the level's order. */
  switches: readonly boolean[];
  /** The switches before the last flip, so only what changed is animated. */
  before: readonly boolean[];
  /** Flips since the level was opened or started over. */
  flips: number;
  /** Counts everything the visitor does, so each move is drawn and announced anew. */
  moves: number;
  /** Which levels have been solved. */
  solved: readonly boolean[];
  /** True when the last move solved its level for the first time, so its marks arrive with the signal. */
  justSolved: boolean;
  /** The line to announce. */
  note: string;
};

function allOff(level: number): boolean[] {
  return LEVELS[level].inputs.map(() => false);
}

export function newGame(): Game {
  return {
    level: 0,
    switches: allOff(0),
    before: allOff(0),
    flips: 0,
    moves: 0,
    solved: LEVELS.map(() => false),
    justSolved: false,
    note: '',
  };
}

/** Flips the switch at `index`. */
export function flip(game: Game, index: number): Game {
  const level = LEVELS[game.level];
  if (!level.inputs[index]) return game;
  const switches = game.switches.map((on, each) => (each === index ? !on : on));
  const wasLit = lampLit(level, game.switches);
  const lit = lampLit(level, switches);
  const flips = game.flips + 1;
  const solved = game.solved.map((done, each) => done || (each === game.level && lit));

  let lamp: string;
  if (lit && wasLit) lamp = 'The lamp stays lit.';
  else if (lit) lamp = `The lamp is lit! ${solvedNote(flips, fewestFlips(level))}`;
  else lamp = wasLit ? 'The lamp goes dark.' : 'The lamp stays dark.';
  if (solved.every(Boolean) && !game.solved.every(Boolean)) lamp += ` That is all ${LEVELS.length} levels.`;

  return {
    ...game,
    switches,
    before: game.switches,
    flips,
    moves: game.moves + 1,
    solved,
    justSolved: lit && !game.solved[game.level],
    note: `Switch ${level.inputs[index].id} is ${switches[index] ? 'on' : 'off'}. ${lamp}`,
  };
}

/** Opens a level, or starts it over, with every switch off. What was solved stays solved. */
export function openLevel(game: Game, level: number): Game {
  if (!LEVELS[level]) return game;
  return {
    ...game,
    level,
    switches: allOff(level),
    before: allOff(level),
    flips: 0,
    moves: game.moves + 1,
    justSolved: false,
    note: `Level ${level + 1}, ${LEVELS[level].name}. Every switch is off.`,
  };
}

/** The next level still to solve, going round after the last one, or null when all are solved. */
export function nextUnsolved(game: Game): number | null {
  for (let step = 1; step <= LEVELS.length; step += 1) {
    const level = (game.level + step) % LEVELS.length;
    if (!game.solved[level]) return level;
  }
  return null;
}

/** Back to the first level with nothing solved. */
export function playAgain(game: Game): Game {
  return openLevel({ ...game, solved: LEVELS.map(() => false) }, 0);
}

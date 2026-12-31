import { describe, expect, test } from '@rstest/core';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  GATE_HEIGHT,
  GATE_RULES,
  GATE_WIDTH,
  LEVELS,
  STEP_MS,
  circuitInWords,
  depths,
  fewestFlips,
  flip,
  gateKinds,
  gateOutput,
  junctions,
  lampDelay,
  lampLit,
  newGame,
  nextUnsolved,
  openLevel,
  playAgain,
  route,
  signalsFor,
  solutions,
  solvedNote,
  wires,
  type CircuitLevel,
  type Game,
  type GateKind,
} from '../../src/lib/logic-circuit';

/** The ids of the switches that are on, e.g. `AC`. */
function names(level: CircuitLevel, switches: readonly boolean[]): string {
  return level.inputs
    .filter((_, index) => switches[index])
    .map(({ id }) => id)
    .join('');
}

/** Flips what solves the level the game is on. */
function solve(game: Game): Game {
  const [answer] = solutions(LEVELS[game.level]);
  return answer.reduce((state, on, index) => (on ? flip(state, index) : state), game);
}

type Segment = { source: string; x1: number; x2: number; y1: number; y2: number };

function segments(level: CircuitLevel): Segment[] {
  return wires(level).flatMap(({ source, points }) =>
    points.slice(1).map(([x, y], index) => {
      const [px, py] = points[index];
      return { source, x1: Math.min(px, x), x2: Math.max(px, x), y1: Math.min(py, y), y2: Math.max(py, y) };
    }),
  );
}

/** True when two traces run along the same line for a stretch; crossing at a point is fine. */
function runTogether(a: Segment, b: Segment): boolean {
  const across = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const down = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
  const vertical = a.x1 === a.x2 && b.x1 === b.x2 && a.x1 === b.x1 && down > 0;
  const horizontal = a.y1 === a.y2 && b.y1 === b.y2 && a.y1 === b.y1 && across > 0;
  return vertical || horizontal;
}

describe('gates', () => {
  // Outputs for 00, 01, 10, 11.
  const TABLES: [GateKind, boolean[]][] = [
    ['AND', [false, false, false, true]],
    ['OR', [false, true, true, true]],
    ['XOR', [false, true, true, false]],
    ['NAND', [true, true, true, false]],
    ['NOR', [true, false, false, false]],
  ];

  for (const [kind, outputs] of TABLES) {
    test(`${kind} follows its truth table`, () => {
      const pairs = [
        [false, false],
        [false, true],
        [true, false],
        [true, true],
      ];
      expect(pairs.map((pair) => gateOutput(kind, pair))).toEqual(outputs);
    });
  }

  test('NOT turns its input round', () => {
    expect(gateOutput('NOT', [true])).toBe(false);
    expect(gateOutput('NOT', [false])).toBe(true);
  });
});

describe('levels', () => {
  test('each starts dark and has exactly one answer', () => {
    const answers = LEVELS.map((level) => solutions(level).map((switches) => names(level, switches)));
    expect(answers).toEqual([['AB'], ['A'], ['BC'], ['AC'], ['AD'], ['ACD']]);
    for (const level of LEVELS) {
      expect(
        lampLit(
          level,
          level.inputs.map(() => false),
        ),
      ).toBe(false);
    }
    expect(LEVELS.map(fewestFlips)).toEqual([2, 1, 2, 2, 2, 3]);
  });

  test('light the lamp exactly when their circuit, written out by hand, says so', () => {
    // One expression per level, using none of the module's own gates or solver.
    const lights: ((a: boolean, b: boolean, c: boolean, d: boolean) => boolean)[] = [
      (a, b) => a && b,
      (a, b) => a && !b,
      (a, b, c) => a !== b && b && c,
      (a, b, c) => (a || b) && !(b && c) && c,
      (a, b, c, d) => a !== b && !b && !c && c !== d,
      (a, b, c, d) => a && c && b !== c && b !== d,
    ];
    expect(lights).toHaveLength(LEVELS.length);
    const either = [false, true];
    LEVELS.forEach((level, index) => {
      for (const a of either) {
        for (const b of either) {
          for (const c of either) {
            for (const d of either) {
              const switches = [a, b, c, d].slice(0, level.inputs.length);
              expect([level.name, switches, lampLit(level, switches)]).toEqual([
                level.name,
                switches,
                lights[index](a, b, c, d),
              ]);
            }
          }
        }
      }
    });
  });

  for (const level of LEVELS) {
    describe(level.name, () => {
      test('is wired from switches and earlier gates, and every one of them is used', () => {
        const known = level.inputs.map(({ id }) => id);
        const used = new Set<string>();
        for (const gate of level.gates) {
          expect(gate.from).toHaveLength(gate.kind === 'NOT' ? 1 : 2);
          for (const [source] of gate.from) {
            expect(known).toContain(source);
            used.add(source);
          }
          known.push(gate.id);
        }
        // Everything but the lamp's gate feeds another gate.
        expect([...used].sort()).toEqual(known.slice(0, -1).sort());
        expect(level.gates.map((gate) => gate.id)).toEqual(level.gates.map((_, index) => `G${index + 1}`));
      });

      test('traces of different sources never share a line, leave the board or cross a gate', () => {
        const all = segments(level);
        all.forEach((a, index) => {
          for (const b of all.slice(index + 1)) {
            if (a.source !== b.source) expect(runTogether(a, b)).toBe(false);
          }
          expect(a.x1 >= 0 && a.x2 <= BOARD_WIDTH && a.y1 >= 0 && a.y2 <= BOARD_HEIGHT).toBe(true);
          for (const gate of level.gates) {
            const inside =
              a.x2 > gate.x - GATE_WIDTH / 2 &&
              a.x1 < gate.x + GATE_WIDTH / 2 &&
              a.y2 > gate.y - GATE_HEIGHT / 2 &&
              a.y1 < gate.y + GATE_HEIGHT / 2;
            expect(inside).toBe(false);
          }
        });
      });

      test('marks a split once for every source that feeds two gates', () => {
        const fed = level.gates.flatMap((gate) => gate.from.map(([source]) => source));
        const split = [...new Set(fed.filter((source, index) => fed.indexOf(source) !== index))];
        expect(
          junctions(level)
            .map((dot) => dot.source)
            .sort(),
        ).toEqual(split.sort());
      });
    });
  }
});

describe('traces', () => {
  test('run straight, or turn in their channel with cut corners', () => {
    expect(route([0, 10], [50, 10], 20)).toEqual([
      [0, 10],
      [50, 10],
    ]);
    expect(route([0, 10], [50, 40], 20)).toEqual([
      [0, 10],
      [16, 10],
      [20, 14],
      [20, 36],
      [24, 40],
      [50, 40],
    ]);
  });

  test('split where they part: opposite ways, the same way, and off a straight run', () => {
    const dots = (index: number) => junctions(LEVELS[index]).map(({ source, x, y }) => [source, x, y]);
    expect(dots(2)).toEqual([['B', 66, 100]]);
    expect(dots(3)).toContainEqual(['C', 66, 160]);
    expect(dots(5)).toContainEqual(['C', 64, 112]);
    expect(dots(5)).toContainEqual(['B', 76, 88]);
  });

  test('light up stage by stage, the lamp last', () => {
    const level = LEVELS[3];
    expect(depths(level)).toEqual({ A: 0, B: 0, C: 0, G1: 1, G2: 1, G3: 2, G4: 3 });
    expect(lampDelay(level)).toBe(4 * STEP_MS);
    const delays = wires(level).map((wire) => wire.delay);
    expect(Math.max(...delays)).toBe(delays[delays.length - 1]);
    expect(Math.max(...delays)).toBeLessThan(lampDelay(level));
  });
});

describe('words', () => {
  test('describe every gate and the lamp, with their state', () => {
    const level = LEVELS[1];
    expect(circuitInWords(level, signalsFor(level, [false, false]))).toEqual([
      'Gate 1 (NOT) reads switch B. It is on.',
      'Gate 2 (AND) reads switch A and gate 1. It is off.',
      'The lamp follows gate 2. It is dark.',
    ]);
    expect(circuitInWords(level, signalsFor(level, [true, false]))[2]).toBe('The lamp follows gate 2. It is lit.');
  });

  test('name each kind of gate once', () => {
    expect(gateKinds(LEVELS[3])).toEqual(['OR', 'NAND', 'AND']);
    for (const kind of LEVELS.flatMap(gateKinds)) expect(GATE_RULES[kind]).toMatch(/\.$/);
  });

  test('count the flips', () => {
    expect(solvedNote(1, 1)).toBe('Solved in 1 flip, the fewest it takes.');
    expect(solvedNote(4, 2)).toBe('Solved in 4 flips. It can be done in 2.');
  });
});

describe('game', () => {
  test('flips switches, says what the lamp does and marks the level solved', () => {
    let game = flip(newGame(), 0);
    expect(game.switches).toEqual([true, false]);
    expect(game.before).toEqual([false, false]);
    expect(game.note).toBe('Switch A is on. The lamp stays dark.');
    expect(game.solved[0]).toBe(false);

    game = flip(game, 1);
    expect(game.note).toBe('Switch B is on. The lamp is lit! Solved in 2 flips, the fewest it takes.');
    expect(game.solved[0]).toBe(true);

    // Turning it off again does not unsolve the level.
    game = flip(game, 1);
    expect(game.note).toBe('Switch B is off. The lamp goes dark.');
    expect(game.solved[0]).toBe(true);
  });

  test('knows the move that first solved a level from later ones', () => {
    const solved = solve(newGame());
    expect(solved.justSolved).toBe(true);
    const dark = flip(solved, 1);
    expect(dark.justSolved).toBe(false);
    // Lit again, but it was solved before.
    expect(flip(dark, 1).justSolved).toBe(false);
    expect(openLevel(solved, 1).justSolved).toBe(false);
  });

  test('ignores a switch or a level that is not there', () => {
    const game = newGame();
    expect(flip(game, 5)).toBe(game);
    expect(openLevel(game, LEVELS.length)).toBe(game);
  });

  test('opens a level with every switch off and nothing to animate', () => {
    const game = openLevel(solve(newGame()), 4);
    expect(game.switches).toEqual([false, false, false, false]);
    expect(game.before).toEqual(game.switches);
    expect(game.flips).toBe(0);
    expect(game.solved[0]).toBe(true);
    expect(game.note).toBe('Level 5, The power of nothing. Every switch is off.');
  });

  test('goes round to levels that were skipped, then has none left', () => {
    let game = solve(openLevel(newGame(), LEVELS.length - 1));
    expect(nextUnsolved(game)).toBe(0);
    for (let level = 0; level < LEVELS.length - 1; level += 1) game = solve(openLevel(game, level));
    expect(game.note).toContain(`That is all ${LEVELS.length} levels.`);
    expect(nextUnsolved(game)).toBeNull();

    const again = playAgain(game);
    expect(again.level).toBe(0);
    expect(again.solved).not.toContain(true);
    expect(again.moves).toBeGreaterThan(game.moves);
  });
});

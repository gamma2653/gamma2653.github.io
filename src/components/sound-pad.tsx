import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  PAD_HINT,
  PAD_NOTES,
  SILENT_NOTE,
  addNote,
  createPadSound,
  describePhrase,
  keyHeightRem,
  soundPadSupported,
  staffY,
  type PadSound,
} from '../lib/sound-pad';

/** Width of one note on the staff, in its own units. */
const STAFF_STEP = 12;
const STAFF_LINES = [12, 22, 32];

/**
 * Six notes to play on About, for sound design and music. Silent until a key
 * is pressed: the audio context is made inside that first click and closed
 * when the pad leaves the page. One tab stop (a toolbar): the arrow keys, Home
 * and End move along it (with Ctrl, Alt or Meta they are left to the browser,
 * so Alt+Left still goes back), Enter or Space plays. Each note is announced in a
 * polite live region and drawn on a small decorative staff; the key's ring is
 * motion-safe. Not rendered where the browser has no Web Audio.
 */
export default function SoundPad() {
  const [supported] = useState(soundPadSupported);
  const [phrase, setPhrase] = useState<number[]>([]);
  const [plays, setPlays] = useState(0);
  const [rings, setRings] = useState<number[]>(() => PAD_NOTES.map(() => 0));
  const [current, setCurrent] = useState(0);
  const [silent, setSilent] = useState(false);
  const soundRef = useRef<PadSound | null>(null);
  const keysRef = useRef<(HTMLButtonElement | null)[]>([]);
  const hintId = useId();

  useEffect(
    () => () => {
      soundRef.current?.close();
      soundRef.current = null;
    },
    [],
  );

  if (!supported) return null;

  function play(index: number) {
    setCurrent(index);
    if (!soundRef.current && !silent) {
      soundRef.current = createPadSound();
      if (!soundRef.current) setSilent(true);
    }
    soundRef.current?.play(index);
    setPhrase((notes) => addNote(notes, index));
    setPlays((count) => count + 1);
    setRings((counts) => counts.map((count, key) => (key === index ? count + 1 : count)));
  }

  function moveAlong(event: KeyboardEvent<HTMLDivElement>) {
    // Alt+Left is Back, Ctrl/Meta+Home and End scroll the page: those belong to the browser.
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const last = PAD_NOTES.length - 1;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = current === last ? 0 : current + 1;
        break;
      case 'ArrowLeft':
        next = current === 0 ? last : current - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    setCurrent(next);
    keysRef.current[next]?.focus();
  }

  const firstShown = plays - phrase.length;

  return (
    <div className="mt-6">
      <p id={hintId} className="text-sm text-gray-600 dark:text-gray-400">
        {PAD_HINT}
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-3">
        <div
          role="toolbar"
          aria-label="Sound pad"
          aria-describedby={hintId}
          onKeyDown={moveAlong}
          className="flex items-end gap-1.5"
        >
          {PAD_NOTES.map((note, index) => (
            <button
              key={note.name}
              ref={(element) => {
                keysRef.current[index] = element;
              }}
              type="button"
              aria-label={note.name === note.label ? undefined : note.name}
              tabIndex={index === current ? 0 : -1}
              onFocus={() => setCurrent(index)}
              onClick={() => play(index)}
              className="relative flex w-9 items-end justify-center rounded-md border border-accent-600 bg-white pb-1.5 font-display text-sm font-bold text-accent-800 shadow-sm hover:bg-accent-50 active:bg-accent-100 dark:border-accent-400 dark:bg-gray-800 dark:text-accent-200 dark:hover:bg-gray-700 dark:active:bg-gray-600 motion-safe:transition-transform motion-safe:active:translate-y-0.5"
              style={{ height: `${keyHeightRem(index)}rem` }}
            >
              {rings[index] > 0 && (
                <span
                  key={rings[index]}
                  aria-hidden="true"
                  data-part="pad-ring"
                  className="pointer-events-none absolute inset-0 hidden rounded-md border-2 border-accent-500 motion-safe:block motion-safe:animate-pad-ring dark:border-accent-300"
                />
              )}
              {note.label}
            </button>
          ))}
        </div>
        <svg
          aria-hidden="true"
          data-part="phrase"
          viewBox="0 0 96 44"
          className="h-11 w-24 shrink-0 text-gray-300 dark:text-gray-600"
        >
          {STAFF_LINES.map((y) => (
            <line key={y} x1={0} x2={96} y1={y} y2={y} stroke="currentColor" strokeWidth={0.75} />
          ))}
          {phrase.map((note, position) => (
            <circle
              key={firstShown + position}
              cx={6 + position * STAFF_STEP}
              cy={staffY(note)}
              r={3.5}
              className="origin-center fill-accent-600 [transform-box:fill-box] motion-safe:animate-note-in dark:fill-accent-300"
            />
          ))}
        </svg>
      </div>
      <p role="status" className="mt-2 min-h-6 text-sm font-semibold text-gray-700 sm:text-base dark:text-gray-300">
        {plays > 0 && <span key={plays}>{silent ? SILENT_NOTE : describePhrase(phrase)}</span>}
      </p>
    </div>
  );
}

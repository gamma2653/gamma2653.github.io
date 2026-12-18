/**
 * About's sound pad: six notes of a C major pentatonic to play, for the
 * sound-design and music side of Beyond Code. Silent until the visitor presses
 * a key (the audio context is only made then, inside their click), and it
 * makes no network request: every note is synthesised.
 */
import { audioContextConstructor } from './spike-sound';

export type PadNote = {
  /** The key's accessible name. */
  name: string;
  /** The text on the key; always the end of `name`, so the visible label is in the name. */
  label: string;
  /** MIDI note number (69 is A4, 440 Hz). */
  midi: number;
};

/** The pad's keys, lowest first. A pentatonic has no clashing notes, so any order sounds fine. */
export const PAD_NOTES: readonly PadNote[] = [
  { name: 'C', label: 'C', midi: 60 },
  { name: 'D', label: 'D', midi: 62 },
  { name: 'E', label: 'E', midi: 64 },
  { name: 'G', label: 'G', midi: 67 },
  { name: 'A', label: 'A', midi: 69 },
  { name: 'high C', label: 'C', midi: 72 },
];

/** Shown above the pad and describing it. */
export const PAD_HINT = 'Sound design and music: six notes to play. Silent until you press one.';
/** Said instead of the note when the browser will not make an audio context. */
export const SILENT_NOTE = 'This browser would not make a sound, so the pad stays silent.';
export const RUN_UP_NOTE = 'A run up the scale!';
/** Said for a run down the whole scale, whether or not a run up came before it (the phrase is too short to tell). */
export const RUN_DOWN_NOTE = 'A run all the way down!';

/** How many of the last notes the staff shows. */
export const PHRASE_LENGTH = 8;

/** Length of one note in seconds. */
export const NOTE_SECONDS = 0.8;
const ATTACK_SECONDS = 0.004;
const DECAY_SECONDS = 0.16;
/** Strength of the fundamental and the next two harmonics; each harmonic also decays faster. */
const HARMONICS = [1, 0.35, 0.12];
/** Loudness of a note, kept well under full scale. */
export const NOTE_GAIN = 0.2;

/** Frequency in Hz of a MIDI note, equal temperament with A4 = 440 Hz. */
export function noteFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * One plucked note: a short rise (so it never clicks on), then a decay in which
 * the upper harmonics fade first. Peaks at 1 and has died away by the end.
 */
export function pluckWaveform(sampleRate: number, hz: number): Float32Array {
  const length = Math.max(1, Math.round(sampleRate * NOTE_SECONDS));
  const samples = new Float32Array(length);
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    let value = 0;
    HARMONICS.forEach((amount, index) => {
      const harmonic = index + 1;
      value += amount * Math.sin(2 * Math.PI * hz * harmonic * t) * Math.exp((-t * harmonic) / DECAY_SECONDS);
    });
    samples[i] = Math.min(1, t / ATTACK_SECONDS) * value;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  if (peak > 0) for (let i = 0; i < length; i++) samples[i] /= peak;
  return samples;
}

/** Height of a key in rem: lower notes are longer bars, as on a glockenspiel. The shortest is 2.5rem (40px). */
export function keyHeightRem(index: number): number {
  return 4.5 - index * 0.4;
}

/** Height of a note on the staff (viewBox 0 0 96 44): higher notes sit higher. */
export function staffY(index: number): number {
  return 36 - index * 5;
}

/** The phrase with one more note, keeping only the last `PHRASE_LENGTH`. */
export function addNote(phrase: readonly number[], index: number): number[] {
  return [...phrase, index].slice(-PHRASE_LENGTH);
}

/** The line announced after a note: a run through the whole scale is cheered, anything else is named. */
export function describePhrase(phrase: readonly number[]): string {
  if (phrase.length === 0) return '';
  const count = PAD_NOTES.length;
  const last = phrase.slice(-count);
  if (last.length === count) {
    if (last.every((note, position) => note === position)) return RUN_UP_NOTE;
    if (last.every((note, position) => note === count - 1 - position)) return RUN_DOWN_NOTE;
  }
  const note = PAD_NOTES[phrase[phrase.length - 1]];
  return note ? `Played ${note.name}.` : '';
}

/** True where the browser can synthesise sound. */
export function soundPadSupported(): boolean {
  return audioContextConstructor() !== null;
}

export type PadSound = {
  /** Plays the note at `index` in `PAD_NOTES`; other indexes are ignored. */
  play: (index: number) => void;
  /** Releases the audio context; nothing plays after this. */
  close: () => void;
};

/** Makes the pad's sound, or returns null where the browser has no Web Audio or refuses a context. */
export function createPadSound(): PadSound | null {
  const Context = audioContextConstructor();
  if (!Context) return null;
  try {
    const context = new Context();
    const buffers = new Map<number, AudioBuffer>();
    let closed = false;

    function bufferFor(index: number): AudioBuffer {
      let buffer = buffers.get(index);
      if (!buffer) {
        const samples = pluckWaveform(context.sampleRate, noteFrequency(PAD_NOTES[index].midi));
        buffer = context.createBuffer(1, samples.length, context.sampleRate);
        buffer.getChannelData(0).set(samples);
        buffers.set(index, buffer);
      }
      return buffer;
    }

    return {
      play(index) {
        if (closed || !PAD_NOTES[index]) return;
        try {
          // Not only `suspended`: Safari leaves a context `interrupted` after a call or an app switch.
          if ((context.state as string) !== 'running') void context.resume().catch(() => {});
          const source = context.createBufferSource();
          source.buffer = bufferFor(index);
          const gain = context.createGain();
          gain.gain.value = NOTE_GAIN;
          source.connect(gain);
          gain.connect(context.destination);
          source.start();
        } catch {
          // A note that cannot be played is skipped.
        }
      },
      close() {
        if (closed) return;
        closed = true;
        try {
          void context.close().catch(() => {});
        } catch {
          // Already closed.
        }
      },
    };
  } catch {
    return null;
  }
}

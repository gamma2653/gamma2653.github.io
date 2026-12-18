import { afterEach, describe, expect, test } from '@rstest/core';
import {
  NOTE_SECONDS,
  PAD_NOTES,
  PHRASE_LENGTH,
  RUN_DOWN_NOTE,
  RUN_UP_NOTE,
  addNote,
  createPadSound,
  describePhrase,
  keyHeightRem,
  noteFrequency,
  pluckWaveform,
  soundPadSupported,
  staffY,
} from '../../src/lib/sound-pad';
import { stubAudio, type AudioStub } from '../test-audio';

let audio: AudioStub | null = null;

afterEach(() => {
  audio?.restore();
  audio = null;
});

function largest(samples: Float32Array): { value: number; at: number } {
  let value = 0;
  let at = 0;
  samples.forEach((sample, index) => {
    if (Math.abs(sample) > value) {
      value = Math.abs(sample);
      at = index;
    }
  });
  return { value, at };
}

describe('PAD_NOTES', () => {
  test('are one octave of a C major pentatonic, lowest first', () => {
    const midi = PAD_NOTES.map((note) => note.midi);
    expect(midi).toEqual([...midi].sort((a, b) => a - b));
    expect(new Set(midi.map((note) => note % 12))).toEqual(new Set([0, 2, 4, 7, 9]));
    expect(midi[midi.length - 1] - midi[0]).toBe(12);
  });

  test('have distinct names that end with the label shown on the key', () => {
    const names = PAD_NOTES.map((note) => note.name);
    expect(new Set(names).size).toBe(names.length);
    for (const note of PAD_NOTES) expect(note.name.endsWith(note.label)).toBe(true);
    expect(names[names.length - 1]).toBe('high C');
  });
});

describe('noteFrequency', () => {
  test('tunes A4 to 440 Hz and doubles per octave', () => {
    expect(noteFrequency(69)).toBe(440);
    expect(noteFrequency(81)).toBe(880);
    expect(noteFrequency(60)).toBeCloseTo(261.63, 2);
  });
});

describe('pluckWaveform', () => {
  test('lasts NOTE_SECONDS, starts at silence, peaks at 1 early and has died away by the end', () => {
    const samples = pluckWaveform(48000, 440);
    expect(samples).toHaveLength(Math.round(48000 * NOTE_SECONDS));
    expect(Math.abs(samples[0])).toBe(0);
    const peak = largest(samples);
    expect(peak.value).toBeCloseTo(1);
    expect(peak.at).toBeLessThan(48000 * 0.05);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.05);
  });

  test('rises over a few samples instead of jumping, so a note never clicks on', () => {
    const samples = pluckWaveform(48000, 523.25);
    expect(Math.abs(samples[1])).toBeLessThan(0.05);
  });

  test('swings both ways', () => {
    const samples = [...pluckWaveform(44100, 261.63)];
    expect(Math.max(...samples.slice(0, 2000))).toBeGreaterThan(0.5);
    expect(Math.min(...samples.slice(0, 2000))).toBeLessThan(-0.5);
  });

  test('is never empty', () => {
    expect(pluckWaveform(1, 440)).toHaveLength(1);
  });
});

describe('keyHeightRem and staffY', () => {
  test('lower notes get longer keys, and every key stays at least 40px tall', () => {
    const heights = PAD_NOTES.map((_, index) => keyHeightRem(index));
    for (let index = 1; index < heights.length; index++) expect(heights[index]).toBeLessThan(heights[index - 1]);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(2.5);
  });

  test('higher notes sit higher on the staff, inside it', () => {
    const heights = PAD_NOTES.map((_, index) => staffY(index));
    for (let index = 1; index < heights.length; index++) expect(heights[index]).toBeLessThan(heights[index - 1]);
    for (const y of heights) {
      expect(y).toBeGreaterThanOrEqual(4);
      expect(y).toBeLessThanOrEqual(40);
    }
  });
});

describe('addNote and describePhrase', () => {
  test('keeps only the last notes, without changing the phrase it was given', () => {
    const before = [0, 1, 2, 3, 4, 5, 0, 1];
    const after = addNote(before, 2);
    expect(after).toHaveLength(PHRASE_LENGTH);
    expect(after).toEqual([1, 2, 3, 4, 5, 0, 1, 2]);
    expect(before).toHaveLength(8);
  });

  test('says nothing before a note and names the last note after', () => {
    expect(describePhrase([])).toBe('');
    expect(describePhrase([2])).toBe('Played E.');
    expect(describePhrase([0, 5])).toBe('Played high C.');
  });

  test('cheers a run up the whole scale and the run back down', () => {
    expect(describePhrase([3, 0, 1, 2, 3, 4, 5])).toBe(RUN_UP_NOTE);
    expect(describePhrase([0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0].slice(-PHRASE_LENGTH))).toBe(RUN_DOWN_NOTE);
    // A run down on its own is cheered too, so the line must not assume a run up came first.
    expect(describePhrase([5, 4, 3, 2, 1, 0])).toBe(RUN_DOWN_NOTE);
    expect(RUN_DOWN_NOTE).not.toMatch(/back/i);
    // Not quite a run: the last note is named.
    expect(describePhrase([0, 1, 2, 3, 5, 4])).toBe('Played A.');
  });
});

describe('createPadSound', () => {
  test('is not there without Web Audio', () => {
    expect(soundPadSupported()).toBe(false);
    expect(createPadSound()).toBeNull();
  });

  test('plays one note per call through a quiet gain, and ignores keys that do not exist', () => {
    audio = stubAudio();
    expect(soundPadSupported()).toBe(true);
    const sound = createPadSound()!;
    expect(audio.contexts).toHaveLength(1);
    expect(audio.started).toBe(0);
    sound.play(0);
    sound.play(5);
    sound.play(0);
    sound.play(6);
    sound.play(-1);
    expect(audio.started).toBe(3);
    expect(audio.gains).toHaveLength(3);
    for (const gain of audio.gains) {
      expect(gain).toBeGreaterThan(0);
      expect(gain).toBeLessThan(1);
    }
  });

  test('resumes a context the browser suspended', () => {
    audio = stubAudio({ state: 'suspended' });
    createPadSound()!.play(2);
    expect(audio.resumed).toBe(1);
    expect(audio.started).toBe(1);
  });

  test('resumes a context Safari interrupted', () => {
    audio = stubAudio({ state: 'interrupted' });
    createPadSound()!.play(0);
    expect(audio.resumed).toBe(1);
    expect(audio.started).toBe(1);
  });

  test('once closed it releases the context and plays nothing more', () => {
    audio = stubAudio();
    const sound = createPadSound()!;
    sound.close();
    sound.close();
    sound.play(0);
    expect(audio.closed).toBe(1);
    expect(audio.started).toBe(0);
  });

  test('uses the prefixed constructor where that is all there is', () => {
    audio = stubAudio({ prefixed: true });
    expect(soundPadSupported()).toBe(true);
    createPadSound()!.play(1);
    expect(audio.started).toBe(1);
  });

  test('gives nothing when the browser refuses a context, and skips a note that cannot play', () => {
    audio = stubAudio({ refuse: true });
    expect(createPadSound()).toBeNull();
    audio.restore();
    audio = stubAudio({ failStart: true });
    const sound = createPadSound()!;
    expect(() => sound.play(0)).not.toThrow();
  });
});

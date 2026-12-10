import { afterEach, describe, expect, test } from '@rstest/core';
import { CLICK_SECONDS, createSpikeSound, spikeSoundSupported, spikeWaveform } from '../../src/lib/spike-sound';
import { stubAudio, type AudioStub } from '../test-audio';

let audio: AudioStub | null = null;

afterEach(() => {
  audio?.restore();
  audio = null;
});

describe('spikeWaveform', () => {
  test('is a few milliseconds long, peaks at 1 and has died away by the end', () => {
    const samples = spikeWaveform(48000);
    expect(samples).toHaveLength(Math.round(48000 * CLICK_SECONDS));
    expect(Math.max(...samples.map(Math.abs))).toBeCloseTo(1);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.05);
    expect(samples[0]).toBe(0);
  });

  test('swings both ways, so it clicks rather than thumps', () => {
    const samples = [...spikeWaveform(44100)];
    expect(Math.max(...samples)).toBeGreaterThan(0.5);
    expect(Math.min(...samples)).toBeLessThan(-0.1);
  });

  test('is never empty', () => {
    expect(spikeWaveform(1)).toHaveLength(1);
  });
});

describe('createSpikeSound', () => {
  test('is not there without Web Audio', () => {
    expect(spikeSoundSupported()).toBe(false);
    expect(createSpikeSound()).toBeNull();
  });

  test('plays one buffered click per call through a quiet gain', () => {
    audio = stubAudio();
    expect(spikeSoundSupported()).toBe(true);
    const sound = createSpikeSound()!;
    expect(audio.contexts).toHaveLength(1);
    expect(audio.started).toBe(0);
    sound.play();
    sound.play();
    expect(audio.started).toBe(2);
    expect(audio.gains).toHaveLength(2);
    expect(audio.gains[0]).toBeGreaterThan(0);
    expect(audio.gains[0]).toBeLessThan(1);
  });

  test('resumes a context the browser suspended', () => {
    audio = stubAudio({ state: 'suspended' });
    createSpikeSound()!.play();
    expect(audio.resumed).toBe(1);
    expect(audio.started).toBe(1);
  });

  test('once closed it releases the context and plays nothing more', () => {
    audio = stubAudio();
    const sound = createSpikeSound()!;
    sound.close();
    sound.close();
    sound.play();
    expect(audio.closed).toBe(1);
    expect(audio.started).toBe(0);
  });

  test('uses the prefixed constructor where that is all there is', () => {
    audio = stubAudio({ prefixed: true });
    expect(spikeSoundSupported()).toBe(true);
    createSpikeSound()!.play();
    expect(audio.started).toBe(1);
  });

  test('gives nothing when the browser refuses a context, and skips a click that cannot play', () => {
    audio = stubAudio({ refuse: true });
    expect(createSpikeSound()).toBeNull();
    audio.restore();
    audio = stubAudio({ failStart: true });
    const sound = createSpikeSound()!;
    expect(() => sound.play()).not.toThrow();
  });
});

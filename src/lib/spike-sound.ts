/**
 * The footer neuron's optional sound: one short click per spike, like the
 * audio monitor on an electrophysiology rig. Off until the visitor turns it
 * on (the audio context is only made then, inside their click), and it makes
 * no network request: the click is synthesised.
 */

/** Length of the click in seconds. */
export const CLICK_SECONDS = 0.006;
const CLICK_HZ = 900;
const CLICK_DECAY_SECONDS = 0.0012;
const CLICK_GAIN = 0.25;

export type AudioContextConstructor = new () => AudioContext;

/** The browser's AudioContext (or the prefixed WebKit one), or null where there is none. Also used by About's sound pad. */
export function audioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/** True where the browser can synthesise sound. */
export function spikeSoundSupported(): boolean {
  return audioContextConstructor() !== null;
}

/** The click's samples: one fast-decaying swing up and down, peaking at 1. */
export function spikeWaveform(sampleRate: number): Float32Array {
  const length = Math.max(1, Math.round(sampleRate * CLICK_SECONDS));
  const samples = new Float32Array(length);
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    samples[i] = Math.sin(2 * Math.PI * CLICK_HZ * t) * Math.exp(-t / CLICK_DECAY_SECONDS);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  if (peak > 0) for (let i = 0; i < length; i++) samples[i] /= peak;
  return samples;
}

export type SpikeSound = {
  /** Plays one click. */
  play: () => void;
  /** Releases the audio context; the sound cannot be played again. */
  close: () => void;
};

/** Makes the sound, or returns null where the browser has no Web Audio or refuses a context. */
export function createSpikeSound(): SpikeSound | null {
  const Context = audioContextConstructor();
  if (!Context) return null;
  try {
    const context = new Context();
    const waveform = spikeWaveform(context.sampleRate);
    const buffer = context.createBuffer(1, waveform.length, context.sampleRate);
    buffer.getChannelData(0).set(waveform);
    let closed = false;
    return {
      play() {
        if (closed) return;
        try {
          if (context.state === 'suspended') void context.resume().catch(() => {});
          const source = context.createBufferSource();
          source.buffer = buffer;
          const gain = context.createGain();
          gain.gain.value = CLICK_GAIN;
          source.connect(gain);
          gain.connect(context.destination);
          source.start();
        } catch {
          // A click that cannot be played is skipped.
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

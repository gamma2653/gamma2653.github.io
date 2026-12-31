type AudioOptions = {
  /** `interrupted` is Safari's own state, e.g. after a call or an app switch. */
  state?: 'running' | 'suspended' | 'interrupted';
  /** Only `webkitAudioContext` exists. */
  prefixed?: boolean;
  /** The constructor throws. */
  refuse?: boolean;
  /** Starting a source throws. */
  failStart?: boolean;
};

export type AudioStub = {
  contexts: unknown[];
  /** Gain of every click played, in order. */
  gains: number[];
  started: number;
  resumed: number;
  closed: number;
  restore: () => void;
};

/** A Web Audio stand-in on `window` (jsdom has none) that records what was played. */
export function stubAudio({ state = 'running', prefixed = false, refuse = false, failStart = false }: AudioOptions = {}) {
  const scope = window as unknown as Record<string, unknown>;
  const original = { AudioContext: scope.AudioContext, webkitAudioContext: scope.webkitAudioContext };
  const stub: AudioStub = {
    contexts: [],
    gains: [],
    started: 0,
    resumed: 0,
    closed: 0,
    restore() {
      scope.AudioContext = original.AudioContext;
      scope.webkitAudioContext = original.webkitAudioContext;
    },
  };

  class FakeAudioContext {
    sampleRate = 48000;
    state = state;
    destination = {};
    constructor() {
      if (refuse) throw new Error('no audio');
      stub.contexts.push(this);
    }
    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      return {
        buffer: null,
        connect: () => {},
        start: () => {
          if (failStart) throw new Error('cannot start');
          stub.started += 1;
        },
      };
    }
    createGain() {
      const gain = { value: 1 };
      return {
        gain,
        connect: () => {
          stub.gains.push(gain.value);
        },
      };
    }
    resume() {
      stub.resumed += 1;
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      stub.closed += 1;
      return Promise.resolve();
    }
  }

  scope.AudioContext = prefixed ? undefined : FakeAudioContext;
  scope.webkitAudioContext = prefixed ? FakeAudioContext : undefined;
  return stub;
}

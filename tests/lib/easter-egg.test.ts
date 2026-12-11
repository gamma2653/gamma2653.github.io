import { describe, expect, rstest, test } from '@rstest/core';
import {
  CASCADE_VOLLEYS,
  KONAMI_CODE,
  SECRETS,
  SECRET_SEQUENCE,
  createKeySequenceMatcher,
  createSecretWatcher,
  createSequenceMatcher,
  greetConsole,
  isInDialog,
  isTypingTarget,
  sendCascadeVolleys,
} from '../../src/lib/easter-egg';
import { FOOTER_SPIKE_EVENT, type FooterSpikeDetail } from '../../src/lib/footer-neuron';

function feed(matches: (key: string) => boolean, keys: string[]): boolean[] {
  return keys.map((key) => matches(key));
}

describe('createSequenceMatcher', () => {
  test('answers true exactly when the last keys spell the sequence', () => {
    const matches = createSequenceMatcher('spike');
    expect(feed(matches, [...'spike'])).toEqual([false, false, false, false, true]);
  });

  test('ignores case and finds the sequence after other keys', () => {
    const matches = createSequenceMatcher('spike');
    expect(feed(matches, [...'xxsPIKE']).at(-1)).toBe(true);
    expect(feed(createSequenceMatcher('spike'), [...'sspike']).at(-1)).toBe(true);
  });

  test('named keys neither count nor break the sequence', () => {
    const matches = createSequenceMatcher('spike');
    expect(feed(matches, ['s', 'Shift', 'p', 'i', 'ArrowLeft', 'k', 'e']).at(-1)).toBe(true);
  });

  test('a wrong letter breaks it', () => {
    const matches = createSequenceMatcher('spike');
    expect(feed(matches, [...'spoke']).some(Boolean)).toBe(false);
  });

  test('starts over after a match', () => {
    const matches = createSequenceMatcher('spike');
    feed(matches, [...'spike']);
    expect(matches('e')).toBe(false);
    expect(feed(matches, [...'spike']).at(-1)).toBe(true);
  });
});

describe('createKeySequenceMatcher', () => {
  test('matches the Konami code on its last key only', () => {
    const results = feed(createKeySequenceMatcher(KONAMI_CODE), [...KONAMI_CODE]);
    expect(results.at(-1)).toBe(true);
    expect(results.slice(0, -1).some(Boolean)).toBe(false);
  });

  test('ignores modifier keys and letter case', () => {
    const keys = [...KONAMI_CODE.slice(0, 8), 'Shift', 'B', 'Shift', 'A'];
    expect(feed(createKeySequenceMatcher(KONAMI_CODE), keys).at(-1)).toBe(true);
  });

  test('any other key breaks it, and it can start again at once', () => {
    const matches = createKeySequenceMatcher(KONAMI_CODE);
    expect(feed(matches, [...KONAMI_CODE.slice(0, 5), 'Enter', ...KONAMI_CODE.slice(5)]).some(Boolean)).toBe(false);
    expect(feed(matches, ['ArrowUp', ...KONAMI_CODE]).at(-1)).toBe(true);
  });

  test('starts over after a match', () => {
    const matches = createKeySequenceMatcher(KONAMI_CODE);
    feed(matches, [...KONAMI_CODE]);
    expect(matches('a')).toBe(false);
    expect(feed(matches, [...KONAMI_CODE]).at(-1)).toBe(true);
  });
});

describe('createSecretWatcher', () => {
  test('names the secret the keys just completed', () => {
    const watch = createSecretWatcher();
    expect([...'spike'].map((key) => watch(key)).at(-1)).toBe('spike');
    expect(KONAMI_CODE.map((key) => watch(key)).at(-1)).toBe('cascade');
    expect([...'d20'].map((key) => watch(key)).at(-1)).toBe('d20');
  });

  test('answers null for ordinary typing', () => {
    const watch = createSecretWatcher();
    expect([...'hello there'].map((key) => watch(key)).every((secret) => secret === null)).toBe(true);
  });

  test('every secret has an id of its own', () => {
    const ids = SECRETS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('isTypingTarget', () => {
  test('is true in fields and editable content', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const inside = document.createElement('span');
    editable.appendChild(inside);
    for (const element of [input, textarea, select, editable, inside]) {
      expect(isTypingTarget(element)).toBe(true);
    }
  });

  test('is false on the page itself and on non-elements', () => {
    expect(isTypingTarget(document.body)).toBe(false);
    expect(isTypingTarget(document.createElement('button'))).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('isInDialog', () => {
  test('is true inside a dialog of any kind', () => {
    for (const make of [
      () => Object.assign(document.createElement('div'), { role: 'dialog' }),
      () => Object.assign(document.createElement('div'), { role: 'alertdialog' }),
      () => document.createElement('dialog'),
    ]) {
      const dialog = make();
      if (dialog.tagName === 'DIV') dialog.setAttribute('role', (dialog as HTMLElement & { role: string }).role);
      const button = document.createElement('button');
      dialog.appendChild(button);
      expect(isInDialog(button)).toBe(true);
      expect(isInDialog(dialog)).toBe(true);
    }
  });

  test('is false on the page itself and on non-elements', () => {
    expect(isInDialog(document.body)).toBe(false);
    expect(isInDialog(document.createElement('button'))).toBe(false);
    expect(isInDialog(window)).toBe(false);
    expect(isInDialog(null)).toBe(false);
  });
});

describe('greetConsole', () => {
  test('prints one styled greeting that hints at the secret', () => {
    const info = rstest.fn();
    greetConsole({ info });
    expect(info).toHaveBeenCalledTimes(1);
    const [message, ...styles] = info.mock.calls[0] as string[];
    expect(message).toContain(`"${SECRET_SEQUENCE}"`);
    // One style argument per %c marker.
    expect(message.match(/%c/g)).toHaveLength(styles.length);
  });

  test('opens with a real lightning bolt and holds no garbled characters', () => {
    const info = rstest.fn();
    greetConsole({ info });
    const [message] = info.mock.calls[0] as string[];
    expect(message.startsWith('%c⚡ Hello')).toBe(true);
    // Anything outside printable ASCII other than the bolt is a sign of a wrong encoding (e.g. "ΓÜí").
    const stray = [...message].filter((char) => char !== '\n' && char !== '⚡' && !/[\x20-\x7E]/.test(char));
    expect(stray).toEqual([]);
  });
});

describe('sendCascadeVolleys', () => {
  test('sends every volley at full strength and counts those taken', () => {
    const send = rstest.fn((strength: number) => strength === 1);
    expect(sendCascadeVolleys(send)).toBe(CASCADE_VOLLEYS);
    expect(send).toHaveBeenCalledTimes(CASCADE_VOLLEYS);
    expect(send.mock.calls.every(([strength]) => strength === 1)).toBe(true);
  });

  test('answers 0 where nothing on the page takes them', () => {
    expect(sendCascadeVolleys()).toBe(0);
  });

  test('goes out as footer spikes, so a network on the page can take them', () => {
    const strengths: number[] = [];
    const take = (event: Event) => {
      strengths.push((event as CustomEvent<FooterSpikeDetail>).detail.strength);
      event.preventDefault();
    };
    window.addEventListener(FOOTER_SPIKE_EVENT, take);
    try {
      expect(sendCascadeVolleys()).toBe(CASCADE_VOLLEYS);
    } finally {
      window.removeEventListener(FOOTER_SPIKE_EVENT, take);
    }
    expect(strengths).toEqual(Array(CASCADE_VOLLEYS).fill(1));
  });
});

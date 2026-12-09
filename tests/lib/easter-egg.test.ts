import { describe, expect, rstest, test } from '@rstest/core';
import {
  SECRET_SEQUENCE,
  createSequenceMatcher,
  greetConsole,
  isTypingTarget,
} from '../../src/lib/easter-egg';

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
});

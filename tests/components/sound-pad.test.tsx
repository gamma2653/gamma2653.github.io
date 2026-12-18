import { afterEach, describe, expect, test } from '@rstest/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import SoundPad from '../../src/components/sound-pad';
import { PAD_HINT, PAD_NOTES, PHRASE_LENGTH, RUN_UP_NOTE, SILENT_NOTE } from '../../src/lib/sound-pad';
import { stubAudio, type AudioStub } from '../test-audio';

let audio: AudioStub | null = null;

afterEach(() => {
  audio?.restore();
  audio = null;
});

function renderPad() {
  const view = render(<SoundPad />);
  const pad = screen.getByRole('toolbar', { name: 'Sound pad' });
  const keys = within(pad).getAllByRole('button');
  const key = (name: string) => within(pad).getByRole('button', { name });
  const staff = view.container.querySelector('[data-part="phrase"]') as SVGSVGElement;
  return { ...view, pad, keys, key, staff, status: screen.getByRole('status') };
}

function classTokens(root: Element): string[] {
  return [root, ...Array.from(root.querySelectorAll('*'))].flatMap((element) =>
    (element.getAttribute('class') ?? '').split(' ').filter(Boolean),
  );
}

describe('SoundPad', () => {
  test('is not offered where the browser cannot make sound', () => {
    const { container } = render(<SoundPad />);
    expect(container).toBeEmptyDOMElement();
  });

  test('is a toolbar of six notes, lowest and longest first, described by its hint', () => {
    audio = stubAudio();
    const { pad, keys, status } = renderPad();
    expect(pad).toHaveAccessibleDescription(PAD_HINT);
    expect(keys.map((key) => key.textContent)).toEqual(PAD_NOTES.map((note) => note.label));
    keys.forEach((key, index) => expect(key).toHaveAccessibleName(PAD_NOTES[index].name));
    const heights = keys.map((key) => parseFloat(key.style.height));
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(status).toBeEmptyDOMElement();
  });

  test('is silent until a key is pressed, then plays that note and names it', () => {
    audio = stubAudio();
    const { key, status } = renderPad();
    expect(audio.contexts).toHaveLength(0);
    expect(audio.started).toBe(0);

    fireEvent.click(key('E'));
    expect(audio.contexts).toHaveLength(1);
    expect(audio.started).toBe(1);
    expect(status).toHaveTextContent('Played E.');

    fireEvent.click(key('high C'));
    expect(audio.contexts).toHaveLength(1);
    expect(audio.started).toBe(2);
    expect(status).toHaveTextContent('Played high C.');
  });

  test('announces a repeated note again', () => {
    audio = stubAudio();
    const { key, status } = renderPad();
    fireEvent.click(key('G'));
    const first = status.firstElementChild;
    expect(first).toHaveTextContent('Played G.');
    // Same text, but a new node: a live region only speaks when its content changes.
    fireEvent.click(key('G'));
    expect(status).toHaveTextContent('Played G.');
    expect(status.childElementCount).toBe(1);
    expect(status.firstElementChild).not.toBe(first);
  });

  test('cheers a run up the scale', () => {
    audio = stubAudio();
    const { keys, status } = renderPad();
    for (const key of keys) fireEvent.click(key);
    expect(status).toHaveTextContent(RUN_UP_NOTE);
    expect(audio.started).toBe(PAD_NOTES.length);
  });

  test('draws the last notes on a decorative staff, higher notes higher', () => {
    audio = stubAudio();
    const { key, staff } = renderPad();
    expect(staff).toHaveAttribute('aria-hidden', 'true');
    expect(staff.querySelectorAll('circle')).toHaveLength(0);

    fireEvent.click(key('C'));
    fireEvent.click(key('A'));
    const [low, high] = Array.from(staff.querySelectorAll('circle'));
    expect(Number(high.getAttribute('cy'))).toBeLessThan(Number(low.getAttribute('cy')));
    expect(Number(high.getAttribute('cx'))).toBeGreaterThan(Number(low.getAttribute('cx')));

    for (let press = 0; press < PHRASE_LENGTH + 3; press++) fireEvent.click(key('D'));
    expect(staff.querySelectorAll('circle')).toHaveLength(PHRASE_LENGTH);
  });

  test('rings the key it played, shown only under motion-safe, as a new ring each press', () => {
    audio = stubAudio();
    const { key, keys } = renderPad();
    for (const each of keys) expect(each.querySelector('[data-part="pad-ring"]')).toBeNull();

    fireEvent.click(key('C'));
    const ring = key('C').querySelector('[data-part="pad-ring"]');
    expect(ring).toHaveAttribute('aria-hidden', 'true');
    expect(ring).toHaveClass('hidden', 'motion-safe:block', 'motion-safe:animate-pad-ring');
    expect(key('D').querySelector('[data-part="pad-ring"]')).toBeNull();
    // The ring does not change the key's name.
    expect(key('C')).toHaveAccessibleName('C');

    fireEvent.click(key('C'));
    expect(key('C').querySelector('[data-part="pad-ring"]')).not.toBe(ring);
  });

  test('moves only under motion-safe', () => {
    audio = stubAudio();
    const { container, key } = renderPad();
    fireEvent.click(key('C'));
    const moving = classTokens(container).filter(
      (token) =>
        /transition|duration-|ease-|delay-|animate-/.test(token) || /(hover|active):.*(scale|translate|rotate)/.test(token),
    );
    expect(moving.length).toBeGreaterThan(0);
    expect(moving.filter((token) => !token.startsWith('motion-safe:'))).toEqual([]);
  });

  test('is one tab stop that the arrow keys, Home and End move along, without playing', () => {
    audio = stubAudio();
    const { keys } = renderPad();
    const stops = () => keys.map((key) => key.tabIndex);
    expect(stops()).toEqual([0, -1, -1, -1, -1, -1]);

    act(() => keys[0].focus());
    expect(fireEvent.keyDown(keys[0], { key: 'ArrowRight' })).toBe(false);
    expect(keys[1]).toHaveFocus();
    expect(stops()).toEqual([-1, 0, -1, -1, -1, -1]);

    fireEvent.keyDown(keys[1], { key: 'End' });
    expect(keys[5]).toHaveFocus();
    fireEvent.keyDown(keys[5], { key: 'ArrowRight' });
    expect(keys[0]).toHaveFocus();
    fireEvent.keyDown(keys[0], { key: 'ArrowLeft' });
    expect(keys[5]).toHaveFocus();
    fireEvent.keyDown(keys[5], { key: 'Home' });
    expect(keys[0]).toHaveFocus();
    expect(stops()).toEqual([0, -1, -1, -1, -1, -1]);

    // With Ctrl, Alt or Meta the keys belong to the browser (Alt+Left is Back).
    expect(fireEvent.keyDown(keys[0], { key: 'ArrowLeft', altKey: true })).toBe(true);
    expect(fireEvent.keyDown(keys[0], { key: 'End', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(keys[0], { key: 'ArrowRight', metaKey: true })).toBe(true);
    expect(keys[0]).toHaveFocus();
    expect(stops()).toEqual([0, -1, -1, -1, -1, -1]);

    // Other keys are left to the page.
    expect(fireEvent.keyDown(keys[0], { key: 'ArrowDown' })).toBe(true);
    expect(audio.contexts).toHaveLength(0);
  });

  test('a key that is played becomes the tab stop', () => {
    audio = stubAudio();
    const { key, keys } = renderPad();
    fireEvent.click(key('G'));
    expect(keys.map((each) => each.tabIndex)).toEqual([-1, -1, -1, 0, -1, -1]);
  });

  test('says so when the browser will not make a sound', () => {
    audio = stubAudio({ refuse: true });
    const { key, status } = renderPad();
    fireEvent.click(key('C'));
    expect(status).toHaveTextContent(SILENT_NOTE);
    fireEvent.click(key('D'));
    expect(status).toHaveTextContent(SILENT_NOTE);
    expect(audio.started).toBe(0);
  });

  test('releases the sound when it leaves the page', () => {
    audio = stubAudio();
    const { key, unmount } = renderPad();
    fireEvent.click(key('C'));
    unmount();
    expect(audio.closed).toBe(1);
  });
});

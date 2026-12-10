import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import {
  anchorOf,
  createField,
  excite,
  fire,
  spikePosition,
  stillFrame,
  step,
  stimulate,
  volley,
  volleySize,
  type Field,
  type Point,
} from '../lib/neural-field';
import { FOOTER_SPIKE_EVENT, type FooterSpikeDetail } from '../lib/footer-neuron';

/** The same layout on every visit, so the reduced-motion frame never changes. */
const SEED = 2653;
const MAX_PIXEL_RATIO = 2;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
/** When the first spike crosses the field: just after the hero text has arrived. */
const OPENING_SPIKE_MS = 900;
/** Potential added to every neuron per pixel scrolled. */
const SCROLL_GAIN = 0.0001;
const MAX_TAPS = 4;
/** Volleys from the footer's neuron kept while the backdrop is off screen, and the gap between them once it is back. */
const MAX_WAITING_VOLLEYS = 5;
const VOLLEY_GAP_MS = 260;

const EDGE_ALPHA = 0.16;
const NODE_ALPHA = 0.32;
const NODE_RADIUS = 1.8;
const TAU = Math.PI * 2;

/** `line` for connections and resting neurons, `spike` for spikes and firing neurons. */
type Ink = { line: string; spike: string };

/** The canvas takes its ink from its own accent utilities, so it follows the theme. */
function readInk(canvas: HTMLCanvasElement): Ink {
  const style = getComputedStyle(canvas);
  const line = style.color;
  const spike = style.stroke && style.stroke !== 'none' ? style.stroke : line;
  return { line, spike };
}

function draw(context: CanvasRenderingContext2D, field: Field, ink: Ink): void {
  const { neurons, synapses, spikes } = field;
  context.clearRect(0, 0, field.width + 1, field.height + 1);

  context.globalAlpha = EDGE_ALPHA;
  context.strokeStyle = ink.line;
  context.lineWidth = 1;
  context.beginPath();
  for (const { a, b } of synapses) {
    context.moveTo(neurons[a].x + neurons[a].dx, neurons[a].y + neurons[a].dy);
    context.lineTo(neurons[b].x + neurons[b].dx, neurons[b].y + neurons[b].dy);
  }
  context.stroke();

  // Resting neurons in one path; firing ones on top, brighter and larger.
  context.globalAlpha = NODE_ALPHA;
  context.fillStyle = ink.line;
  context.beginPath();
  for (const neuron of neurons) {
    if (neuron.glow > 0) continue;
    const x = neuron.x + neuron.dx;
    const y = neuron.y + neuron.dy;
    context.moveTo(x + NODE_RADIUS, y);
    context.arc(x, y, NODE_RADIUS, 0, TAU);
  }
  context.fill();

  context.fillStyle = ink.spike;
  for (const neuron of neurons) {
    if (neuron.glow <= 0) continue;
    const x = neuron.x + neuron.dx;
    const y = neuron.y + neuron.dy;
    context.globalAlpha = 0.18 * neuron.glow;
    context.beginPath();
    context.arc(x, y, NODE_RADIUS + 9 * neuron.glow, 0, TAU);
    context.fill();
    context.globalAlpha = NODE_ALPHA + (0.85 - NODE_ALPHA) * neuron.glow;
    context.beginPath();
    context.arc(x, y, NODE_RADIUS + 1.2 * neuron.glow, 0, TAU);
    context.fill();
  }

  for (const spike of spikes) {
    const { x, y } = spikePosition(field, spike);
    context.globalAlpha = 0.2;
    context.beginPath();
    context.arc(x, y, 5, 0, TAU);
    context.fill();
    context.globalAlpha = 0.9;
    context.beginPath();
    context.arc(x, y, 1.6, 0, TAU);
    context.fill();
  }
  context.globalAlpha = 1;
}

type NeuralBackdropProps = {
  /** Classes for the wrapper: position and size it; the canvas fills it. */
  className?: string;
};

/**
 * A field of spiking neurons drawn behind the home hero (see
 * src/lib/neural-field.ts). Purely decorative: hidden from assistive
 * technology and from the pointer, so it never takes a click or a focus,
 * and not shown when printing or in forced-colors (high contrast) mode.
 *
 * A spike from the footer's neuron arrives as a volley from the bottom edge
 * (kept until the field is next on screen when it is not).
 *
 * It animates only while it is on screen, the tab is visible and motion is
 * allowed; under `prefers-reduced-motion: reduce` it draws one still frame.
 * `data-state` on the canvas says which: `running`, `paused`, `still`, or
 * `off` when the browser gives no 2D canvas. `data-volleys` counts the footer
 * volleys shown so far.
 */
export default function NeuralBackdrop({ className }: NeuralBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let found: CanvasRenderingContext2D | null = null;
    try {
      found = canvas.getContext('2d');
    } catch {
      found = null;
    }
    if (!found) {
      canvas.dataset.state = 'off';
      return;
    }
    const context = found;

    const reducedQuery = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_MOTION) : null;
    const canAnimate = typeof window.requestAnimationFrame === 'function';
    let reduced = !canAnimate || (reducedQuery?.matches ?? false);
    let onScreen = true;
    let hidden = document.hidden;
    let ink = readInk(canvas);
    let field: Field = createField(0, 0, SEED);
    let frame = 0;
    let last: number | null = null;
    let elapsed = 0;
    let opened = false;
    // Client coordinates: turned into field coordinates once per frame.
    let pointer: Point | null = null;
    let taps: Point[] = [];
    let pendingExcite = 0;
    // Sizes of the volleys the footer's neuron has sent and the field has not shown yet.
    let volleys: number[] = [];
    let sinceVolley = VOLLEY_GAP_MS;
    let shown = 0;
    let scrollY = window.scrollY;

    const running = () => !reduced && onScreen && !hidden && field.neurons.length > 0;

    const rebuild = (width: number, height: number) => {
      field = createField(width, height, SEED);
      if (reduced) stillFrame(field);
      elapsed = 0;
      opened = false;
      last = null;
      taps = [];
      pendingExcite = 0;
    };

    const tick = (now: number) => {
      frame = 0;
      const dt = last === null ? 16 : now - last;
      last = now;
      elapsed += dt;
      const rect = canvas.getBoundingClientRect();
      const local = (point: Point): Point => ({ x: point.x - rect.left, y: point.y - rect.top });
      for (const tap of taps) stimulate(field, local(tap));
      taps = [];
      if (pendingExcite > 0) {
        excite(field, pendingExcite);
        pendingExcite = 0;
      }
      sinceVolley += dt;
      if (volleys.length > 0 && sinceVolley >= VOLLEY_GAP_MS) {
        volley(field, volleys.shift()!);
        sinceVolley = 0;
        shown += 1;
        canvas.dataset.volleys = String(shown);
      }
      if (!opened && elapsed >= OPENING_SPIKE_MS) {
        opened = true;
        const anchor = anchorOf(field);
        if (anchor >= 0) fire(field, anchor);
      }
      step(field, dt, pointer ? local(pointer) : null);
      draw(context, field, ink);
      if (running()) frame = window.requestAnimationFrame(tick);
    };

    const update = () => {
      const run = running();
      canvas.dataset.state = reduced ? 'still' : run ? 'running' : 'paused';
      if (run && frame === 0) {
        last = null;
        frame = window.requestAnimationFrame(tick);
      } else if (!run && frame !== 0) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.ceil(rect.width);
      const height = Math.ceil(rect.height);
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (width !== field.width || height !== field.height) rebuild(width, height);
      draw(context, field, ink);
      update();
    };

    // devicePixelRatio can change with no change of size (the window moves to
    // another screen): a media query on the current ratio says when.
    let ratioQuery: MediaQueryList | null = null;
    const onRatioChange = () => {
      watchRatio();
      resize();
    };
    const watchRatio = () => {
      ratioQuery?.removeEventListener?.('change', onRatioChange);
      ratioQuery =
        typeof window.matchMedia === 'function'
          ? window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
          : null;
      ratioQuery?.addEventListener?.('change', onRatioChange);
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY };
    };
    const onPointerDown = (event: PointerEvent) => {
      const point = { x: event.clientX, y: event.clientY };
      if (running() && taps.length < MAX_TAPS) taps.push(point);
      // A finger on the screen acts as the pointer until it lifts.
      if (event.pointerType !== 'mouse') pointer = point;
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') pointer = null;
    };
    const onPointerOut = (event: PointerEvent) => {
      // Leaving the window.
      if (!event.relatedTarget) pointer = null;
    };
    const onScroll = () => {
      const y = window.scrollY;
      if (running()) pendingExcite += Math.abs(y - scrollY) * SCROLL_GAIN;
      scrollY = y;
    };
    // A spike from the footer's neuron: shown now, or kept for when the field is next on screen.
    const onFooterSpike = (event: Event) => {
      if (reduced || field.neurons.length === 0) return;
      const strength = (event as CustomEvent<FooterSpikeDetail | undefined>).detail?.strength ?? 0;
      if (volleys.length >= MAX_WAITING_VOLLEYS) volleys.shift();
      volleys.push(volleySize(strength));
      event.preventDefault();
    };
    const onVisibility = () => {
      hidden = document.hidden;
      update();
    };
    const onReducedMotion = (event: MediaQueryListEvent) => {
      reduced = !canAnimate || event.matches;
      volleys = [];
      rebuild(field.width, field.height);
      draw(context, field, ink);
      update();
    };

    const passive = { passive: true };
    window.addEventListener('pointermove', onPointerMove, passive);
    window.addEventListener('pointerdown', onPointerDown, passive);
    window.addEventListener('pointerup', onPointerEnd, passive);
    window.addEventListener('pointercancel', onPointerEnd, passive);
    window.addEventListener('pointerout', onPointerOut, passive);
    window.addEventListener('scroll', onScroll, passive);
    window.addEventListener(FOOTER_SPIKE_EVENT, onFooterSpike);
    document.addEventListener('visibilitychange', onVisibility);
    reducedQuery?.addEventListener?.('change', onReducedMotion);

    // Redraw in the new ink when the theme class on <html> changes.
    const themeObserver =
      typeof MutationObserver === 'function'
        ? new MutationObserver(() => {
            ink = readInk(canvas);
            if (!running()) draw(context, field, ink);
          })
        : null;
    themeObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const viewObserver =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            onScreen = entries[entries.length - 1].isIntersecting;
            update();
          })
        : null;
    viewObserver?.observe(canvas);

    const sizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
    if (sizeObserver) sizeObserver.observe(canvas);
    else window.addEventListener('resize', resize);

    watchRatio();
    resize();

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      frame = 0;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('pointerout', onPointerOut);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resize);
      window.removeEventListener(FOOTER_SPIKE_EVENT, onFooterSpike);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedQuery?.removeEventListener?.('change', onReducedMotion);
      ratioQuery?.removeEventListener?.('change', onRatioChange);
      themeObserver?.disconnect();
      viewObserver?.disconnect();
      sizeObserver?.disconnect();
    };
  }, []);

  return (
    <div aria-hidden="true" className={clsx('pointer-events-none select-none print:hidden forced-colors:hidden', className)}>
      <canvas
        ref={canvasRef}
        className="block h-full w-full text-accent-700 stroke-accent-500 dark:text-accent-300 dark:stroke-accent-200 motion-safe:animate-backdrop-in"
      />
    </div>
  );
}

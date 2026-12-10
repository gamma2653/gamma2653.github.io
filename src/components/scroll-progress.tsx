import { useEffect, useRef } from 'react';
import { scrollProgress } from '../lib/motion';

/**
 * Reading progress: a thin teal bar along the bottom edge of the nav that
 * fills as the page scrolls. It follows the scroll position the visitor
 * controls and never moves on its own; only its short easing is motion-safe.
 * It hides on pages too short to scroll, never prints, and is `aria-hidden`
 * (the scrollbar already tells assistive technology where the reader is).
 * Updates are written straight to the element, at most once per frame, so
 * scrolling never re-renders the nav.
 */
export default function ScrollProgress() {
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    let pending = false;
    let frame = 0;

    const update = () => {
      pending = false;
      const progress = scrollProgress(window.scrollY, document.documentElement.scrollHeight, window.innerHeight);
      bar.dataset.state = progress === null ? 'idle' : 'tracking';
      bar.dataset.progress = (progress ?? 0).toFixed(2);
      bar.style.transform = `scaleX(${progress ?? 0})`;
    };

    // One update per frame, however many scroll events arrive in it.
    const schedule = () => {
      if (pending) return;
      pending = true;
      if (typeof window.requestAnimationFrame === 'function') {
        frame = window.requestAnimationFrame(update);
      } else {
        update();
      }
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // The page grows and shrinks under a fixed viewport: route changes, lazy images.
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    resize?.observe(document.body);

    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      resize?.disconnect();
      if (pending && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(frame);
      }
    };
  }, []);

  return (
    <span
      ref={barRef}
      aria-hidden="true"
      data-testid="scroll-progress"
      data-state="idle"
      data-progress="0.00"
      // Inline transform only: a Tailwind scale-x-* class would set `scale` and multiply with it.
      style={{ transform: 'scaleX(0)' }}
      className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left bg-accent-500 dark:bg-accent-400 forced-colors:bg-[CanvasText] data-[state=idle]:opacity-0 print:hidden motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out"
    />
  );
}

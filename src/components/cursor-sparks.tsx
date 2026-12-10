import { useEffect, useRef } from 'react';
import { MAX_SPARKS, SPARK_MS, shouldSpark, sparkDrift, sparksAllowed, type SparkPoint } from '../lib/sparks';

const SPARK_CLASS =
  'absolute size-1.5 rounded-full bg-accent-400 shadow-[0_0_6px_var(--color-accent-400)] dark:bg-accent-300 motion-safe:animate-spark';

/**
 * A faint trail of teal sparks behind a mouse or pen. Only with a fine pointer
 * and when motion is allowed (both checked on every spark, so a change applies
 * at once); touch never sparks. Sparks are plain DOM nodes in a decorative,
 * click-through layer, so moving the pointer never re-renders React.
 */
export default function CursorSparks() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = layer.current;
    if (!root) return;
    let last: SparkPoint | null = null;

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const next = { x: event.clientX, y: event.clientY, t: event.timeStamp };
      if (!shouldSpark(last, next) || !sparksAllowed()) return;
      last = next;
      while (root.childElementCount >= MAX_SPARKS) root.firstElementChild?.remove();

      const spark = document.createElement('span');
      spark.dataset.part = 'spark';
      spark.className = SPARK_CLASS;
      const { dx, dy } = sparkDrift();
      spark.style.left = `${next.x}px`;
      spark.style.top = `${next.y}px`;
      spark.style.setProperty('--spark-dx', `${dx}px`);
      spark.style.setProperty('--spark-dy', `${dy}px`);
      root.appendChild(spark);
      window.setTimeout(() => spark.remove(), SPARK_MS);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      root.replaceChildren();
    };
  }, []);

  return (
    <div
      ref={layer}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden print:hidden forced-colors:hidden"
    />
  );
}

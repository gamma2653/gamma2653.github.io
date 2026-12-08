import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { meanHeadingError, type Engine, type LayerResult, type RunResult } from '../../lib/spikeserve';

const RASTER_WIDTH = 900;
const RATE_HEIGHT = 44;
const GAP = 6;
/** Layers shown as plots to begin with; the rest are a click away. */
const SHOWN_AT_FIRST = 4;

const rasterHeight = (size: number) => Math.max(48, Math.min(180, size * 2));

/**
 * Every spike of one layer as a dot (time across, cell up), with the layer's
 * spikes per millisecond as bars underneath. Drawn on a canvas because a run
 * has tens of thousands of spikes; the numbers are in the table beside it.
 */
function Raster({ id, layer, durationMs }: { id: string; layer: LayerResult; durationMs: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const height = rasterHeight(layer.size) + GAP + RATE_HEIGHT;

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;

    const draw = () => {
      // jsdom has no canvas; a browser without one shows the label only.
      let context: CanvasRenderingContext2D | null = null;
      try {
        context = element.getContext('2d');
      } catch {
        return;
      }
      if (!context) return;
      const top = rasterHeight(layer.size);
      context.clearRect(0, 0, RASTER_WIDTH, height);
      // The canvas takes its ink from its own text colour, so it follows the theme.
      context.fillStyle = getComputedStyle(element).color;
      const perMs = RASTER_WIDTH / durationMs;
      const perCell = top / layer.size;
      const dot = Math.max(1, Math.min(3, perCell));
      for (const [time, unit] of layer.spikes) {
        context.fillRect(time * perMs, top - (unit + 1) * perCell, Math.max(1, perMs), dot);
      }
      // Spikes per millisecond, the tallest column of pixels filling the strip.
      const columns = new Array<number>(RASTER_WIDTH).fill(0);
      layer.population.forEach((count, ms) => {
        const column = Math.min(RASTER_WIDTH - 1, Math.floor(ms * perMs));
        columns[column] = Math.max(columns[column], count);
      });
      const tallest = Math.max(1, ...columns);
      context.globalAlpha = 0.6;
      columns.forEach((count, column) => {
        const bar = (count / tallest) * RATE_HEIGHT;
        if (bar > 0) context.fillRect(column, height - bar, 1, bar);
      });
      context.globalAlpha = 1;
    };

    draw();
    // Redraw in the new ink when the theme class on <html> changes.
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(draw);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [layer, durationMs, height]);

  return (
    <canvas
      ref={canvas}
      width={RASTER_WIDTH}
      height={height}
      role="img"
      aria-label={`Spikes of layer ${id} over ${durationMs} ms: ${layer.spike_count} spikes from ${layer.size} cells. Dots are single spikes by cell; the bars below are spikes per millisecond.`}
      className="block h-auto w-full rounded-md bg-gray-50 text-accent-700 dark:bg-gray-900 dark:text-accent-300"
    />
  );
}

const PLOT = { width: 900, height: 200, left: 36, bottom: 18, top: 6 };

/** Where a ring's activity sits over time, in degrees, against the true heading when there is one. */
function BumpPlot({ id, layer, result }: { id: string; layer: LayerResult; result: RunResult }) {
  const bump = layer.bump;
  if (!bump) return null;
  const inner = { width: PLOT.width - PLOT.left, height: PLOT.height - PLOT.bottom - PLOT.top };
  const x = (index: number) => PLOT.left + ((index + 0.5) * bump.window_ms * inner.width) / result.duration_ms;
  const y = (degrees: number) => PLOT.top + inner.height - (degrees / 360) * inner.height;
  const truth = result.world?.heading_deg;
  const error = meanHeadingError(result, id);

  return (
    <figure className="mt-4">
      <svg
        viewBox={`0 0 ${PLOT.width} ${PLOT.height}`}
        role="img"
        aria-label={`Where the activity of ring ${id} sits over time, in degrees${truth ? ', against the true heading of the simulated robot' : ''}.`}
        className="block h-auto w-full rounded-md bg-gray-50 dark:bg-gray-900"
      >
        {[0, 90, 180, 270, 360].map((degrees) => (
          <g key={degrees}>
            <line x1={PLOT.left} x2={PLOT.width} y1={y(degrees)} y2={y(degrees)} className="stroke-gray-300 dark:stroke-gray-700" strokeWidth="1" />
            <text x={PLOT.left - 6} y={y(degrees) + 4} textAnchor="end" fontSize="11" className="fill-gray-600 dark:fill-gray-300">
              {degrees}
            </text>
          </g>
        ))}
        {truth?.map((degrees, index) =>
          degrees == null ? null : <circle key={index} cx={x(index)} cy={y(degrees)} r="2.5" className="fill-gray-400 dark:fill-gray-500" />,
        )}
        {bump.position.map((position, index) =>
          position == null ? null : (
            <circle key={index} cx={x(index)} cy={y((position * 360) / layer.size)} r="1.6" className="fill-accent-700 dark:fill-accent-300" />
          ),
        )}
      </svg>
      <figcaption className="mt-1 text-xs text-gray-600 dark:text-gray-300">
        Ring {id}: where its activity sits, in degrees, once every {bump.window_ms} ms (teal).
        {truth && ' Grey is the true heading of the simulated robot.'}
        {error != null && ` Mean distance between the two: ${error.toFixed(1)} degrees.`}
      </figcaption>
    </figure>
  );
}

/** The final weights of a learning connection, one bar per synapse (target by target). */
function LearnedWeights({ entry }: { entry: NonNullable<RunResult['plastic']>[number] }) {
  const weights = entry.weights.flat();
  const largest = Math.max(1e-9, ...weights.map(Math.abs));
  const bar = 900 / Math.max(1, weights.length);
  return (
    <figure className="mt-4">
      <svg
        viewBox="0 0 900 80"
        role="img"
        aria-label={`Learned weights from ${entry.source} to ${entry.target}: ${weights.length} synapses, largest ${largest.toFixed(2)}.`}
        className="block h-auto w-full rounded-md bg-gray-50 dark:bg-gray-900"
      >
        {weights.map((weight, index) => {
          const size = (Math.abs(weight) / largest) * 76;
          return <rect key={index} x={index * bar} y={78 - size} width={Math.max(1, bar - 1)} height={size} className="fill-accent-700 dark:fill-accent-300" />;
        })}
      </svg>
      <figcaption className="mt-1 text-xs text-gray-600 dark:text-gray-300">
        What the connection from {entry.source} to {entry.target} learned: one bar per synapse, in the order of the cells
        of {entry.target}. Largest weight {largest.toFixed(2)}.
      </figcaption>
    </figure>
  );
}

const number = (value: number | null | undefined, digits = 2) => (value == null ? 'none' : value.toFixed(digits));

type ResultsProps = {
  result: RunResult;
  engine: Engine;
  source: 'live' | 'recorded';
};

export default function Results({ result, engine, source }: ResultsProps) {
  const ids = Object.keys(result.layers);
  // Chosen by the visitor for this result; a new result starts from the first few again.
  const [chosen, setChosen] = useState<{ result: RunResult; ids: string[] } | null>(null);
  const shown = chosen?.result === result ? chosen.ids : ids.slice(0, SHOWN_AT_FIRST);
  const toggle = (id: string) =>
    setChosen({ result, ids: shown.includes(id) ? shown.filter((other) => other !== id) : ids.filter((other) => other === id || shown.includes(other)) });

  return (
    <div>
      <p className="text-sm text-gray-600 dark:text-gray-300">
        <span
          className={clsx(
            'mr-2 inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium',
            source === 'live'
              ? 'border-accent-200 bg-accent-50 text-accent-800 dark:border-accent-800 dark:bg-accent-950 dark:text-accent-200'
              : 'border-gray-300 bg-gray-100 text-gray-800 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100',
          )}
        >
          {source === 'live' ? 'Run just now' : 'Recorded run'}
        </span>
        {result.name}: {result.duration_ms} ms in {result.steps} steps of {result.step_ms} ms, seed {result.seed}. Engine: SpikeServe{' '}
        {engine.spikeserve} on Sapicore {engine.sapicore.version ?? 'unknown'}
        {engine.sapicore.commit ? ` (${engine.sapicore.commit})` : ''}.
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">What each layer did</caption>
          <thead>
            <tr className="border-b border-gray-200 text-xs text-gray-600 dark:border-gray-700 dark:text-gray-300">
              <th scope="col" className="py-1 pr-3 font-medium">Layer</th>
              <th scope="col" className="py-1 pr-3 font-medium">Cells</th>
              <th scope="col" className="py-1 pr-3 font-medium">Spikes</th>
              <th scope="col" className="py-1 pr-3 font-medium">Rate per cell (Hz)</th>
              <th scope="col" className="py-1 pr-3 font-medium">Rhythm (Hz)</th>
              <th scope="col" className="py-1 pr-3 font-medium">Regularity</th>
              <th scope="col" className="py-1 pr-3 font-medium">Synchrony</th>
              <th scope="col" className="py-1 font-medium">Plot</th>
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => {
              const layer = result.layers[id];
              return (
                <tr key={id} className="border-b border-gray-100 dark:border-gray-800">
                  <th scope="row" className="py-1 pr-3 font-medium">{id}</th>
                  <td className="py-1 pr-3">{layer.size}</td>
                  <td className="py-1 pr-3">
                    {layer.spike_count}
                    {layer.spikes_truncated && ' (not all plotted)'}
                  </td>
                  <td className="py-1 pr-3">{number(layer.mean_rate_hz)}</td>
                  <td className="py-1 pr-3">{layer.rhythm.peak_hz ? number(layer.rhythm.peak_hz) : 'none'}</td>
                  <td className="py-1 pr-3">{layer.rhythm.peak_hz ? number(layer.rhythm.regularity, 3) : 'none'}</td>
                  <td className="py-1 pr-3">{number(layer.rhythm.synchrony, 3)}</td>
                  <td className="py-1">
                    <input type="checkbox" checked={shown.includes(id)} onChange={() => toggle(id)} aria-label={`Plot layer ${id}`} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-gray-600 dark:text-gray-300">
        Rhythm is the beat of the layer's spikes per millisecond and regularity how cleanly it repeats (1 is perfect).
        Synchrony is how much the cells fire together (0 not at all, 1 as one).
      </p>

      {shown.map((id) => (
        <section key={id} aria-label={`Layer ${id}`} className="mt-6">
          <h3 className="font-display text-base font-semibold">{id}</h3>
          <Raster id={id} layer={result.layers[id]} durationMs={result.duration_ms} />
          <BumpPlot id={id} layer={result.layers[id]} result={result} />
        </section>
      ))}

      {result.plastic?.map((entry) => <LearnedWeights key={entry.connection} entry={entry} />)}
    </div>
  );
}

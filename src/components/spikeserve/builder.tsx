import { useState } from 'react';
import clsx from 'clsx';
import {
  DENDRITIC_KINDS,
  FORM_INPUT_FIELDS,
  LAYER_KINDS,
  LAYER_PARAMS,
  STEP_SIZES_MS,
  durationMs,
  unitCount,
  type Connection,
  type Description,
  type Layer,
  type LayerKind,
  type NetworkInput,
  type Pattern,
} from '../../lib/spikeserve';

const control =
  'mt-1 block w-full rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100';
const caption = 'block text-xs font-medium text-gray-600 dark:text-gray-300';
const smallButton =
  'rounded-md border border-gray-300 px-2.5 py-1 text-sm font-medium text-gray-700 hover:border-accent-500 hover:text-accent-700 dark:border-gray-600 dark:text-gray-200 dark:hover:border-accent-400 dark:hover:text-accent-300';
const note = 'text-xs text-gray-600 dark:text-gray-300';

const format = (value: number | null | undefined) => (value == null ? '' : String(value));
const parse = (text: string) => (text.trim() === '' ? undefined : Number(text));

type NumberFieldProps = {
  label: string;
  value: number | null | undefined;
  /** Called with undefined when an optional field is emptied. */
  onChange: (value: number | undefined) => void;
  optional?: boolean;
  placeholder?: string;
};

/**
 * A number typed as text, so that "-", "1." and "" can sit in the box on the
 * way to a number. Only a finished number is passed up; a required field that
 * is left empty goes back to its value when focus leaves.
 */
export function NumberField({ label, value, onChange, optional = false, placeholder }: NumberFieldProps) {
  const [text, setText] = useState(format(value));
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    // The value changed from outside (another preset, the JSON view): show it.
    setSeen(value);
    if (parse(text) !== (value ?? undefined)) setText(format(value));
  }

  return (
    <label className={caption}>
      {label}
      <input
        type="text"
        inputMode="decimal"
        className={control}
        value={text}
        placeholder={placeholder}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          const number = parse(next);
          if (number === undefined) {
            if (optional) onChange(undefined);
          } else if (Number.isFinite(number)) {
            onChange(number);
          }
        }}
        onBlur={() => {
          const number = parse(text);
          if (number === undefined ? !optional : !Number.isFinite(number)) setText(format(value));
        }}
      />
    </label>
  );
}

type SelectFieldProps<T extends string> = {
  label: string;
  value: T;
  options: readonly (T | { value: T; label: string })[];
  onChange: (value: T) => void;
};

function SelectField<T extends string>({ label, value, options, onChange }: SelectFieldProps<T>) {
  const items = options.map((option) => (typeof option === 'string' ? { value: option, label: option } : option));
  return (
    <label className={caption}>
      {label}
      <select className={control} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {!items.some((item) => item.value === value) && <option value={value}>{value}</option>}
        {items.map((item, index) => (
          // By position: two layers can share a name for as long as it takes to fix it.
          <option key={index} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}

type RowProps = {
  summary: string;
  onRemove: () => void;
  removeLabel: string;
  children: React.ReactNode;
};

/** One layer, connection or input: a line that opens into its fields. */
function Row({ summary, onRemove, removeLabel, children }: RowProps) {
  return (
    <li className="rounded-lg border border-gray-200 dark:border-gray-700">
      <details>
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">{summary}</summary>
        <div className="border-t border-gray-200 px-3 py-3 dark:border-gray-700">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>
          <button type="button" className={clsx(smallButton, 'mt-3')} onClick={onRemove} aria-label={removeLabel}>
            Remove
          </button>
        </div>
      </details>
    </li>
  );
}

function replaceAt<T>(items: T[], index: number, item: T): T[] {
  return items.map((existing, at) => (at === index ? item : existing));
}

function withoutKey<T extends object>(object: T, key: string): T {
  const copy = { ...object } as Record<string, unknown>;
  delete copy[key];
  return copy as T;
}

function freshLayerId(layers: Layer[]): string {
  const taken = new Set(layers.map((layer) => layer.id));
  let n = layers.length + 1;
  while (taken.has(`L${n}`)) n += 1;
  return `L${n}`;
}

const PATTERN_DEFAULTS: Record<Pattern['kind'], Pattern> = {
  all: { kind: 'all' },
  one: { kind: 'one', shift: 0 },
  random: { kind: 'random', probability: 0.1 },
  ring: { kind: 'ring', sigma: 3, shift: 0 },
};

const INPUT_DEFAULTS: Record<string, Record<string, number>> = {
  constant: { amplitude: 50, spread: 0 },
  noise: { std: 5 },
  bump: { amplitude: 30, center: 0, sigma: 3 },
};

const PATTERN_LABELS = [
  { value: 'all', label: 'all to all' },
  { value: 'one', label: 'one to one' },
  { value: 'random', label: 'random' },
  { value: 'ring', label: 'ring (falls off with distance)' },
] as const;

const BRANCH_LABELS = [
  { value: 'soma', label: 'soma' },
  { value: 'a', label: 'branch a' },
  { value: 'b', label: 'branch b' },
] as const;

function layerSummary(layer: Layer): string {
  return `${layer.id}: ${layer.size} ${layer.kind} ${layer.size === 1 ? 'cell' : 'cells'}${layer.topology === 'ring' ? ', in a ring' : ''}`;
}

function connectionSummary(connection: Connection): string {
  const kind = connection.pattern?.kind ?? 'all';
  const learns = connection.plasticity ? ', learns' : '';
  return `${connection.source} to ${connection.target}: ${kind}, weight ${connection.weight}${learns}`;
}

function inputSummary(input: NetworkInput): string {
  const window = input.stop ? `${input.start ?? 0} to ${input.stop} ms` : `from ${input.start ?? 0} ms`;
  return `${input.kind} into ${input.target}, ${window}`;
}

type BuilderProps = {
  description: Description;
  onChange: (description: Description) => void;
};

/**
 * The form view of a description: layers, connections, inputs and the run
 * settings. What it does not edit (a world, a learning rule, a parameter
 * drawn from a range, inputs read from the world) it leaves exactly as it is.
 */
export default function Builder({ description, onChange }: BuilderProps) {
  const layers = description.layers;
  const connections = description.connections ?? [];
  const inputs = description.inputs ?? [];
  const simulation = description.simulation ?? {};
  const layerIds = layers.map((layer) => layer.id);
  const kindOf = (id: string) => layers.find((layer) => layer.id === id)?.kind;

  const setLayer = (index: number, layer: Layer) => {
    const before = layers[index].id;
    const renamed = (id: string) => (id === before ? layer.id : id);
    onChange({
      ...description,
      layers: replaceAt(layers, index, layer),
      // A renamed layer keeps its connections and inputs.
      ...(before !== layer.id && {
        connections: connections.map((c) => ({ ...c, source: renamed(c.source), target: renamed(c.target) })),
        inputs: inputs.map((i) => ({ ...i, target: renamed(i.target) })),
      }),
    });
  };
  const removeLayer = (index: number) => {
    const gone = layers[index].id;
    onChange({
      ...description,
      layers: layers.filter((_, at) => at !== index),
      connections: connections.filter((c) => c.source !== gone && c.target !== gone),
      inputs: inputs.filter((i) => i.target !== gone),
    });
  };
  const setConnection = (index: number, connection: Connection) =>
    onChange({ ...description, connections: replaceAt(connections, index, connection) });
  const setInput = (index: number, input: NetworkInput) =>
    onChange({ ...description, inputs: replaceAt(inputs, index, input) });
  const setSimulation = (patch: Description['simulation']) =>
    onChange({ ...description, simulation: { ...simulation, ...patch } });

  return (
    <div className="space-y-8">
      <section aria-labelledby="builder-layers">
        <h3 id="builder-layers" className="font-display text-lg font-semibold">
          Layers
        </h3>
        <p className={note}>
          {layers.length} {layers.length === 1 ? 'layer' : 'layers'}, {unitCount(description)} cells in all.
        </p>
        <ul className="mt-3 space-y-2">
          {layers.map((layer, index) => (
            <Row
              key={index}
              summary={layerSummary(layer)}
              onRemove={() => removeLayer(index)}
              removeLabel={`Remove layer ${layer.id}`}
            >
              <label className={caption}>
                Name
                <input
                  type="text"
                  className={control}
                  value={layer.id}
                  maxLength={24}
                  onChange={(event) => setLayer(index, { ...layer, id: event.target.value })}
                />
              </label>
              <SelectField<LayerKind>
                label="Kind"
                value={layer.kind}
                options={LAYER_KINDS}
                onChange={(kind) => {
                  const allowed = LAYER_PARAMS[kind] ?? [];
                  const params = Object.fromEntries(Object.entries(layer.params ?? {}).filter(([name]) => allowed.includes(name)));
                  setLayer(index, { ...layer, kind, params });
                }}
              />
              <NumberField label="Cells" value={layer.size} onChange={(size) => size !== undefined && setLayer(index, { ...layer, size })} />
              <SelectField
                label="Arrangement"
                value={layer.topology ?? 'none'}
                options={[
                  { value: 'none', label: 'no order' },
                  { value: 'ring', label: 'ring' },
                ]}
                onChange={(topology) => setLayer(index, { ...layer, topology })}
              />
              {(LAYER_PARAMS[layer.kind] ?? []).map((name) => {
                const value = layer.params?.[name];
                if (typeof value === 'object' && value !== null) {
                  return (
                    <p key={name} className={caption}>
                      {name}
                      <span className="mt-1 block py-1 text-sm font-normal">
                        {value.min} to {value.max}, drawn per cell (edit as JSON)
                      </span>
                    </p>
                  );
                }
                return (
                  <NumberField
                    key={name}
                    label={name}
                    value={value}
                    optional
                    placeholder="default"
                    onChange={(next) =>
                      setLayer(index, {
                        ...layer,
                        params: next === undefined ? withoutKey(layer.params ?? {}, name) : { ...layer.params, [name]: next },
                      })
                    }
                  />
                );
              })}
            </Row>
          ))}
        </ul>
        <button
          type="button"
          className={clsx(smallButton, 'mt-3')}
          onClick={() =>
            onChange({
              ...description,
              layers: [...layers, { id: freshLayerId(layers), kind: 'lif', size: 20, params: {}, topology: 'none' }],
            })
          }
        >
          Add a layer
        </button>
      </section>

      <section aria-labelledby="builder-connections">
        <h3 id="builder-connections" className="font-display text-lg font-semibold">
          Connections
        </h3>
        <p className={note}>
          A positive weight excites and a negative one inhibits. With a reversal potential the weight is a conductance
          instead, and the reversal decides which.
        </p>
        <ul className="mt-3 space-y-2">
          {connections.map((connection, index) => {
            const pattern = connection.pattern ?? PATTERN_DEFAULTS.all;
            const setPattern = (next: Pattern) => setConnection(index, { ...connection, pattern: next });
            const dendritic = DENDRITIC_KINDS.includes(kindOf(connection.target) as LayerKind);
            return (
              <Row
                key={index}
                summary={connectionSummary(connection)}
                onRemove={() => onChange({ ...description, connections: connections.filter((_, at) => at !== index) })}
                removeLabel={`Remove connection ${connection.source} to ${connection.target}`}
              >
                <SelectField label="From" value={connection.source} options={layerIds} onChange={(source) => setConnection(index, { ...connection, source })} />
                <SelectField
                  label="To"
                  value={connection.target}
                  options={layerIds}
                  onChange={(target) => {
                    const keepsBranch = DENDRITIC_KINDS.includes(kindOf(target) as LayerKind);
                    setConnection(index, { ...connection, target, branch: keepsBranch ? (connection.branch ?? null) : null });
                  }}
                />
                <SelectField
                  label="Pattern"
                  value={pattern.kind}
                  options={PATTERN_LABELS}
                  onChange={(kind) => setPattern(PATTERN_DEFAULTS[kind])}
                />
                {pattern.kind === 'random' && (
                  <NumberField label="Probability" value={pattern.probability} onChange={(p) => p !== undefined && setPattern({ ...pattern, probability: p })} />
                )}
                {pattern.kind === 'ring' && (
                  <NumberField label="Width (sigma, cells)" value={pattern.sigma} onChange={(s) => s !== undefined && setPattern({ ...pattern, sigma: s })} />
                )}
                {(pattern.kind === 'one' || pattern.kind === 'ring') && (
                  <NumberField label="Shift (cells)" value={pattern.shift ?? 0} onChange={(s) => s !== undefined && setPattern({ ...pattern, shift: s })} />
                )}
                <NumberField label="Weight" value={connection.weight} onChange={(weight) => weight !== undefined && setConnection(index, { ...connection, weight })} />
                <NumberField
                  label="Delay (ms)"
                  value={connection.delay_ms ?? 1}
                  onChange={(delay_ms) => delay_ms !== undefined && setConnection(index, { ...connection, delay_ms })}
                />
                <NumberField
                  label="Decay (tau, ms)"
                  value={connection.tau_decay ?? 0}
                  onChange={(tau_decay) => tau_decay !== undefined && setConnection(index, { ...connection, tau_decay })}
                />
                <NumberField
                  label="Reversal (mV)"
                  value={connection.reversal}
                  optional
                  placeholder="none: a current"
                  onChange={(reversal) => setConnection(index, { ...connection, reversal: reversal ?? null })}
                />
                {dendritic && (
                  <SelectField
                    label="Lands on"
                    value={connection.branch ?? 'soma'}
                    options={BRANCH_LABELS}
                    onChange={(branch) => setConnection(index, { ...connection, branch: branch === 'soma' ? null : branch })}
                  />
                )}
                {connection.plasticity != null && (
                  <p className={clsx(note, 'col-span-full')}>This connection learns as the network runs. Its learning rule is edited as JSON.</p>
                )}
              </Row>
            );
          })}
        </ul>
        <button
          type="button"
          className={clsx(smallButton, 'mt-3')}
          disabled={layers.length === 0}
          onClick={() =>
            onChange({
              ...description,
              connections: [
                ...connections,
                {
                  source: layerIds[0],
                  target: layerIds[1] ?? layerIds[0],
                  pattern: { kind: 'all' },
                  weight: 1,
                  delay_ms: 1,
                  tau_decay: 0,
                  reversal: null,
                  branch: null,
                  plasticity: null,
                },
              ],
            })
          }
        >
          Add a connection
        </button>
      </section>

      <section aria-labelledby="builder-inputs">
        <h3 id="builder-inputs" className="font-display text-lg font-semibold">
          Input currents
        </h3>
        <p className={note}>What drives the network from outside. A stop of 0 means until the end.</p>
        <ul className="mt-3 space-y-2">
          {inputs.map((input, index) => {
            const fields = FORM_INPUT_FIELDS[input.kind];
            return (
              <Row
                key={index}
                summary={inputSummary(input)}
                onRemove={() => onChange({ ...description, inputs: inputs.filter((_, at) => at !== index) })}
                removeLabel={`Remove ${input.kind} input into ${input.target}`}
              >
                {fields ? (
                  <SelectField
                    label="Kind"
                    value={input.kind}
                    options={Object.keys(FORM_INPUT_FIELDS)}
                    onChange={(kind) =>
                      setInput(index, { start: input.start ?? 0, stop: input.stop ?? 0, kind, target: input.target, ...INPUT_DEFAULTS[kind] })
                    }
                  />
                ) : (
                  <p className={caption}>
                    Kind
                    <span className="mt-1 block py-1 text-sm font-normal">{input.kind}</span>
                  </p>
                )}
                <SelectField label="Into" value={input.target} options={layerIds} onChange={(target) => setInput(index, { ...input, target })} />
                <NumberField label="Start (ms)" value={input.start ?? 0} onChange={(start) => start !== undefined && setInput(index, { ...input, start })} />
                <NumberField label="Stop (ms)" value={input.stop ?? 0} onChange={(stop) => stop !== undefined && setInput(index, { ...input, stop })} />
                {(fields ?? []).map((name) => (
                  <NumberField
                    key={name}
                    label={name}
                    value={input[name] as number | undefined}
                    onChange={(next) => next !== undefined && setInput(index, { ...input, [name]: next })}
                  />
                ))}
                {!fields && (
                  <p className={clsx(note, 'col-span-full')}>
                    This input reads what the simulated robot does. Its other settings are edited as JSON.
                  </p>
                )}
              </Row>
            );
          })}
        </ul>
        <button
          type="button"
          className={clsx(smallButton, 'mt-3')}
          disabled={layers.length === 0}
          onClick={() =>
            onChange({
              ...description,
              inputs: [...inputs, { start: 0, stop: 0, kind: 'constant', target: layerIds[0], ...INPUT_DEFAULTS.constant }],
            })
          }
        >
          Add an input
        </button>
      </section>

      <section aria-labelledby="builder-run">
        <h3 id="builder-run" className="font-display text-lg font-semibold">
          Run settings
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <NumberField label="Steps" value={simulation.steps ?? 1000} onChange={(steps) => steps !== undefined && setSimulation({ steps })} />
          <SelectField
            label="Step (ms)"
            value={String(simulation.step_ms ?? 1)}
            options={STEP_SIZES_MS.map(String)}
            onChange={(step_ms) => setSimulation({ step_ms: Number(step_ms) })}
          />
          <NumberField label="Seed" value={simulation.seed ?? 1} onChange={(seed) => seed !== undefined && setSimulation({ seed })} />
          <p className={caption}>
            Simulated time
            <span className="mt-1 block py-1 text-sm font-normal">{durationMs(description)} ms</span>
          </p>
        </div>
        {description.world != null && (
          <p className={clsx(note, 'mt-3')}>
            This network also has a simulated robot that turns in a walled room and feeds it turning speed and depth. The
            room and the turns are edited as JSON.
          </p>
        )}
      </section>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import PageHeader from '../page-header';
import Card from '../card';
import Builder from './builder';
import Results from './results';
import {
  SERVICE_URL,
  ServiceError,
  checkService,
  loadIndex,
  loadRecorded,
  problems,
  runLive,
  sameDescription,
  type Description,
  type Engine,
  type PresetEntry,
  type Recorded,
  type RecordedIndex,
  type RunResult,
} from '../../lib/spikeserve';

const externalLink = { target: '_blank', rel: 'noopener noreferrer' } as const;
const PAPER = 'https://arxiv.org/abs/1903.02504';
const SAPICORE = 'https://github.com/cplab/sapicore';
/** The preset the page opens on. */
const FIRST_PRESET = 'ping';

const primaryButton =
  'rounded-md bg-accent-700 px-4 py-2 text-sm font-semibold text-white hover:bg-accent-800 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600 dark:disabled:bg-gray-700 dark:disabled:text-gray-300';
const quietButton =
  'rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:border-accent-500 hover:text-accent-700 dark:border-gray-600 dark:text-gray-200 dark:hover:border-accent-400 dark:hover:text-accent-300';
const pressed = 'border-accent-600 bg-accent-50 text-accent-800 dark:border-accent-400 dark:bg-accent-950 dark:text-accent-200';

type Shown = { result: RunResult; engine: Engine; source: 'live' | 'recorded'; description: Description };
type Service = 'checking' | 'online' | 'offline';
type Run =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'failed'; message: string; detail: string[] };

function isDescription(value: unknown): value is Description {
  return typeof value === 'object' && value !== null && Array.isArray((value as Description).layers);
}

type LabProps = {
  /** Where the live service is. Empty: there is none, and only recorded runs are shown. */
  serviceUrl?: string;
};

/**
 * The SpikeServe page's content: pick a ready-made network, change it in the
 * form or as JSON, run it on the live service when there is one, and read the
 * results. Without a service it shows the recorded run of each ready-made network.
 */
export default function Lab({ serviceUrl = SERVICE_URL }: LabProps) {
  const [index, setIndex] = useState<RecordedIndex | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState<Recorded | null>(null);
  const [description, setDescription] = useState<Description | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [service, setService] = useState<Service>(serviceUrl ? 'checking' : 'offline');
  const [view, setView] = useState<'form' | 'json'>('form');
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [run, setRun] = useState<Run>({ state: 'idle' });
  const running = useRef<AbortController | null>(null);
  /** The ready-made network being loaded; a newer choice replaces it. */
  const choosing = useRef<AbortController | null>(null);

  const choose = async (entry: PresetEntry) => {
    running.current?.abort();
    choosing.current?.abort();
    const controller = new AbortController();
    choosing.current = controller;
    try {
      const loaded = await loadRecorded(entry, controller.signal);
      // Another network was chosen while this one loaded: that one wins.
      if (controller.signal.aborted) return;
      setRecorded(loaded);
      setDescription(loaded.description);
      setJsonText(JSON.stringify(loaded.description, null, 2));
      setJsonError(null);
      setShown({ result: loaded.result, engine: loaded.engine, source: 'recorded', description: loaded.description });
      setRun({ state: 'idle' });
      setLoadError(null);
    } catch {
      if (controller.signal.aborted) return;
      setLoadError(`The recorded run of "${entry.name}" could not be loaded.`);
    } finally {
      if (choosing.current === controller) choosing.current = null;
    }
  };

  useEffect(() => {
    let current = true;
    loadIndex()
      .then(async (loaded) => {
        if (!current) return;
        setIndex(loaded);
        const first = loaded.presets.find((entry) => entry.preset === FIRST_PRESET) ?? loaded.presets[0];
        if (first) await choose(first);
      })
      .catch(() => current && setLoadError('The recorded runs could not be loaded.'));
    checkService(serviceUrl).then((engine) => current && setService(engine ? 'online' : 'offline'));
    return () => {
      current = false;
      running.current?.abort();
      choosing.current?.abort();
    };
    // When the page opens (the service address does not change after that).
  }, [serviceUrl]);

  const edit = (next: Description) => {
    setDescription(next);
    setJsonText(JSON.stringify(next, null, 2));
    setJsonError(null);
  };

  const editJson = (text: string) => {
    setJsonText(text);
    try {
      const parsed: unknown = JSON.parse(text);
      if (!isDescription(parsed)) {
        setJsonError('A description is an object with a "layers" list.');
        return;
      }
      setDescription(parsed);
      setJsonError(null);
    } catch {
      setJsonError('This is not valid JSON yet.');
    }
  };

  const unchanged = recorded !== null && description !== null && sameDescription(description, recorded.description);
  const stale = shown !== null && description !== null && !sameDescription(description, shown.description);
  const canRun = description !== null && jsonError === null && run.state !== 'running' && (service === 'online' || (unchanged && stale));

  const start = async () => {
    if (!description) return;
    const found = problems(description);
    if (found.length > 0) {
      setRun({ state: 'failed', message: 'This network cannot be run as it is.', detail: found });
      return;
    }
    if (service !== 'online') {
      if (recorded && unchanged) {
        setShown({ result: recorded.result, engine: recorded.engine, source: 'recorded', description: recorded.description });
      }
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    setRun({ state: 'running' });
    try {
      const answer = await runLive(description, controller.signal, serviceUrl);
      // Cancelled while the answer was already on its way: it is not wanted any more.
      if (controller.signal.aborted) {
        setRun({ state: 'idle' });
        return;
      }
      setShown({ result: answer.result, engine: answer.engine, source: 'live', description });
      setRun({ state: 'idle' });
    } catch (error) {
      if (controller.signal.aborted) {
        setRun({ state: 'idle' });
      } else if (error instanceof ServiceError) {
        if (error.status === 0) setService('offline');
        setRun({
          state: 'failed',
          message: error.message,
          detail: error.detail.map((problem) => `${problem.loc.join(' > ')}: ${problem.msg}`),
        });
      } else {
        setRun({ state: 'failed', message: 'The run failed.', detail: [] });
      }
    } finally {
      if (running.current === controller) running.current = null;
    }
  };

  return (
    <>
      <PageHeader title="SpikeServe: build a spiking network">
        <p>
          Describe a network of spiking neurons as layers and the connections between them, and see what it does. The
          simulations run on{' '}
          <a href={SAPICORE} {...externalLink}>
            Sapicore
          </a>
          , a spiking-network engine from Cornell's Computational Physiology Lab, behind a small service I wrote that
          turns a plain description into a network and reports what every layer did.
        </p>
        <p>
          Two networks come ready to run and to take apart. One is a pyramidal-interneuron gamma rhythm: excitatory
          cells drive inhibitory cells, which silence them until the inhibition wears off, and the two settle into a
          beat. The other is the head-direction, mapping and localisation network of{' '}
          <a href={PAPER} {...externalLink}>
            Tang, Shah and Michmizos (2019)
          </a>
          , in which a rotating robot learns a map of the walls around it and then uses the map to correct its sense of
          heading.
        </p>
      </PageHeader>

      <p role="status" className="mb-6 max-w-prose text-sm text-gray-700 dark:text-gray-200">
        {service === 'checking' && 'Looking for the live service.'}
        {service === 'online' && 'The live service is answering: whatever network you describe is run when you press Run.'}
        {service === 'offline' &&
          (serviceUrl
            ? 'The live service is not answering right now, so this page shows recorded runs of the ready-made networks. You can still open them up and read how they are built; a changed network cannot be run until the service is back.'
            : 'This page shows recorded runs of the ready-made networks. The live service that runs a network you have changed is not connected yet, so you can open the networks up and read how they are built, but not run a changed one.')}
      </p>

      {loadError && (
        <p role="alert" className="mb-6 text-sm font-medium text-red-700 dark:text-red-300">
          {loadError}
        </p>
      )}

      <section aria-labelledby="spikeserve-presets">
        <h2 id="spikeserve-presets" className="mb-3 font-display text-xl font-bold sm:text-2xl">
          Start from
        </h2>
        {index === null && !loadError && <p className="text-sm text-gray-600 dark:text-gray-300">Loading the networks.</p>}
        <div className="flex flex-wrap gap-2">
          {index?.presets.map((entry) => (
            <button
              key={entry.preset}
              type="button"
              aria-pressed={recorded?.preset === entry.preset}
              onClick={() => choose(entry)}
              className={clsx(quietButton, recorded?.preset === entry.preset && pressed)}
            >
              {entry.name}
            </button>
          ))}
        </div>
        {recorded && <p className="mt-3 max-w-prose text-sm text-gray-600 dark:text-gray-300">{recorded.description.description}</p>}
      </section>

      {description && (
        <Card as="section" reveal={false} className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold sm:text-2xl">The network</h2>
            <div className="flex gap-2" role="group" aria-label="How to edit the network">
              <button type="button" aria-pressed={view === 'form'} onClick={() => setView('form')} className={clsx(quietButton, view === 'form' && pressed)}>
                Form
              </button>
              <button type="button" aria-pressed={view === 'json'} onClick={() => setView('json')} className={clsx(quietButton, view === 'json' && pressed)}>
                JSON
              </button>
            </div>
          </div>

          <div className="mt-4">
            {view === 'form' ? (
              <Builder description={description} onChange={edit} />
            ) : (
              <div>
                <label htmlFor="spikeserve-json" className="block text-sm font-medium text-gray-700 dark:text-gray-200">
                  The whole description, as the service receives it
                </label>
                <textarea
                  id="spikeserve-json"
                  value={jsonText}
                  onChange={(event) => editJson(event.target.value)}
                  spellCheck={false}
                  rows={20}
                  className="mt-2 block w-full rounded-md border border-gray-300 bg-white p-3 font-mono text-xs text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                />
                {jsonError && (
                  <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">
                    {jsonError}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-gray-200 pt-4 dark:border-gray-700">
            {run.state === 'running' ? (
              <button type="button" className={quietButton} onClick={() => running.current?.abort()}>
                Cancel
              </button>
            ) : (
              (service === 'online' || canRun) && (
                <button type="button" className={primaryButton} disabled={!canRun} onClick={start}>
                  {service === 'online' ? 'Run' : 'Show the recorded run'}
                </button>
              )
            )}
            {recorded && !unchanged && run.state !== 'running' && (
              <button type="button" className={quietButton} onClick={() => edit(recorded.description)}>
                Undo my changes
              </button>
            )}
            <p role="status" className="text-sm text-gray-600 dark:text-gray-300">
              {run.state === 'running' && 'Running. A long run can take a minute or two.'}
              {run.state !== 'running' && service !== 'online' && !unchanged && 'A changed network needs the live service to run.'}
              {run.state !== 'running' && service === 'offline' && unchanged && 'Below is the recorded run of this network.'}
            </p>
          </div>

          {run.state === 'failed' && (
            <div role="alert" className="mt-4 text-sm text-red-700 dark:text-red-300">
              <p className="font-medium">{run.message}</p>
              {run.detail.length > 0 && (
                <ul className="mt-1 list-disc pl-5">
                  {run.detail.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>
      )}

      {shown && (
        <section aria-labelledby="spikeserve-results" className="mt-10">
          <h2 id="spikeserve-results" className="mb-3 font-display text-xl font-bold sm:text-2xl">
            What it did
          </h2>
          {stale && (
            <p className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-200">
              These results are for the network as it was before your changes.
            </p>
          )}
          <Results result={shown.result} engine={shown.engine} source={shown.source} />
        </section>
      )}
    </>
  );
}

import { ErrorPanel } from './error-notice';
import { MetricIcon } from './metric-item';
import { Spinner } from '@/components/spinner';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { formatTimestamp } from '@/lib/format';
import { sampleKey } from '@/lib/metric-families';
import type { AdminMetricsState } from '@/lib/admin-metrics';
import type { WorkerMetricsStore } from '@/lib/worker-metrics-store';
import { HEADER_ACTION, PAGE_SUBTITLE, PAGE_TITLE } from '@/lib/styles';

const valueFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });

function formatValue(value: number): string {
  if (Number.isNaN(value)) return 'NaN';
  if (!Number.isFinite(value)) return value > 0 ? '+Inf' : '-Inf';
  return valueFormatter.format(value);
}

function formatChange(change: number): string {
  return `${change > 0 ? '+' : ''}${formatValue(change)}`;
}

export function MetricsNotice({
  status,
  dismissFor,
}: {
  status: 'disabled' | 'unavailable';
  dismissFor?: string;
}) {
  // Only the overview can be dismissed. Keep setup help on the Metrics page.
  const key = dismissFor && `libbitcoinAdminMetricsNotice:${new URL(dismissFor).origin}:${status}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return !!key && localStorage.getItem(key) === 'dismissed';
    } catch {
      return false;
    }
  });
  if (dismissed) return null;

  return (
    <div
      className={
        status === 'disabled'
          ? 'flex items-start rounded-xl border border-amber-300/30 bg-amber-300/5 text-sm'
          : 'flex items-center gap-2 text-sm'
      }
    >
      {status === 'disabled' ? (
        <MetricsInstructions />
      ) : (
        <p role="status" className="text-textMuted">
          Metrics unavailable. Retrying…
        </p>
      )}
      {key && (
        <button
          type="button"
          aria-label="Dismiss metrics notice"
          title="Dismiss metrics notice"
          className={`text-textMuted hover:text-textPrimary hover:bg-surface/70 size-10 shrink-0 rounded-lg text-xl leading-none ${status === 'disabled' ? 'mt-1 mr-1 sm:mt-3.5' : ''}`}
          onClick={() => {
            setDismissed(true);
            try {
              localStorage.setItem(key, 'dismissed');
            } catch {
              // The notice stays hidden in this view when storage is unavailable.
            }
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}

function MetricsInstructions() {
  return (
    <details className="group min-w-0 flex-1">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex-1 basis-96">
          <strong className="block font-semibold text-amber-300">Node metrics are disabled</strong>
          <span className="text-textMuted mt-1 block">
            Enable metrics to see the server version and node uptime, plus charts for CPU usage,
            memory and disk space.
          </span>
        </span>
        <span className="flex items-center gap-1.5 font-medium text-amber-300">
          How to enable
          <MetricIcon name="chevron" className="group-open:rotate-180" />
        </span>
      </summary>
      <div className="text-textMuted space-y-2 px-4 pb-4">
        <p>
          Set the following in your node configuration file, then restart <code>bs</code>.
        </p>
        <pre className="bg-surface text-textPrimary rounded-lg px-3 py-2">
          <code>{'[metrics]\nenable = true'}</code>
        </pre>
      </div>
    </details>
  );
}

// The node's metrics, by family.
export function Metrics({ metrics }: { metrics: Pick<WorkerMetricsStore, 'subscribeAdminMetrics' | 'getAdminMetrics'> }) {
  const live = useSyncExternalStore(metrics.subscribeAdminMetrics, metrics.getAdminMetrics);
  const [frozen, setFrozen] = useState<AdminMetricsState | null>(null);
  const paused = frozen !== null;
  const poll = frozen ?? live;
  const [search, setSearch] = useState('');
  const families = useMemo(() => {
    if (poll.status !== 'ready') return [];
    const term = search.trim().toLowerCase();
    if (term === '') return poll.families;
    return poll.families.filter((family) => family.name.toLowerCase().includes(term));
  }, [poll, search]);

  return (
    <section className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className={PAGE_TITLE}>Metrics</h1>
          <p className={PAGE_SUBTITLE}>
            The node&apos;s metrics
            {poll.status === 'ready' ? `, at ${formatTimestamp(poll.time, false)}` : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFrozen(paused ? null : live);
          }}
          className={HEADER_ACTION}
        >
          {paused ? 'Thaw' : 'Freeze'}
        </button>
      </header>

      <label className="block">
        <span className="sr-only">Search metrics</span>
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          placeholder="Search metrics…"
          className="bg-surface/80 text-textPrimary placeholder:text-textMuted/60 w-full rounded-md border-0 px-3 py-2 text-sm focus:ring-0"
        />
      </label>

      {poll.status === 'failed' ? (
        <ErrorPanel title="Could not load metrics" error={poll.message} />
      ) : poll.status === 'loading' ? (
        <p className="border-accent/30 bg-surface/80 text-textMuted rounded-2xl border p-5 text-sm">
          <Spinner label="Loading metrics…" />
        </p>
      ) : poll.status === 'disabled' || poll.status === 'unavailable' ? (
        <MetricsNotice status={poll.status} />
      ) : families.length === 0 ? (
        <p className="border-accent/30 bg-surface/80 text-textMuted rounded-2xl border p-5 text-sm">
          No metrics match.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {families.map((family) => (
            <section
              key={family.name}
              className="border-accent/30 bg-surface/80 min-w-0 space-y-2 rounded-2xl border p-4"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-accent min-w-0 truncate font-mono text-sm font-semibold" title={family.name}>
                  {family.name}
                </h2>
                <span className="text-accentSecondary shrink-0 text-xs tracking-wide uppercase">{family.type}</span>
              </div>
              <table className="w-full table-auto text-sm">
                <tbody>
                  {family.samples.map((sample) => {
                    const key = sampleKey(sample);
                    const before = poll.previous.get(key);
                    const change = before === undefined ? 0 : sample.value - before;
                    const suffix = sample.name === family.name ? '' : sample.name.slice(family.name.length);
                    const labels = Object.entries(sample.labels);
                    return (
                      <tr key={key} className="border-accentSecondary/10 border-t first:border-t-0">
                        <td className="text-textMuted max-w-0 py-1 pr-3 font-mono text-xs break-all">
                          {suffix && <span className="text-textPrimary">{suffix} </span>}
                          {labels.length === 0 && !suffix
                            ? '—'
                            : labels.map(([name, value]) => `${name}=${value}`).join(' ')}
                        </td>
                        <td className={`w-px py-1 pr-3 text-right whitespace-nowrap tabular-nums ${change > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {change !== 0 && Number.isFinite(change) && formatChange(change)}
                        </td>
                        <td className="text-textPrimary w-px py-1 text-right whitespace-nowrap tabular-nums">
                          {formatValue(sample.value)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

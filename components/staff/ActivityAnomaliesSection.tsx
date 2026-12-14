'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ROUTES, type ActivityAnomalyFlag, type ApiResponse } from '@/lib/contracts';

export interface ActivityAnomaliesSectionProps {
  initialAnomalies: ActivityAnomalyFlag[];
}

export function ActivityAnomaliesSection({ initialAnomalies }: ActivityAnomaliesSectionProps) {
  const router = useRouter();
  const [anomalies, setAnomalies] = useState<ActivityAnomalyFlag[]>(initialAnomalies);
  const [isClearing, setIsClearing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleClearAll() {
    if (isClearing || anomalies.length === 0) return;
    setIsClearing(true);
    setErrorMessage(null);

    try {
      const res = await fetch(ROUTES.api.staff.clearActivityWarnings, {
        method: 'POST',
      });
      const body = (await res.json()) as ApiResponse<{ clearedAt: string }>;

      if (!res.ok || !body.ok) {
        setErrorMessage(
          !body.ok && body.message ? body.message : 'Unable to clear warnings right now.',
        );
        return;
      }

      setAnomalies([]);
      router.refresh();
    } catch {
      setErrorMessage('Network error while clearing warnings. Please try again.');
    } finally {
      setIsClearing(false);
    }
  }

  return (
    <section aria-label="Anomaly Flags" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plug-border pb-2">
        <h2 className="text-xl font-semibold text-white">Anything unusual</h2>
        <div className="flex items-center gap-3">
          <span className="text-sm text-plug-muted">
            {anomalies.length === 0 ? 'All clear' : `${anomalies.length} to look at`}
          </span>
          {anomalies.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              disabled={isClearing}
              aria-busy={isClearing}
              className="inline-flex min-h-9 items-center rounded-xl border border-plug-border bg-plug-surface px-3 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:border-white hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isClearing ? 'Clearing...' : 'Clear all'}
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-red-500/60 bg-red-950/40 px-4 py-3 text-xs text-red-200"
        >
          {errorMessage}
        </div>
      )}

      {anomalies.length === 0 ? (
        <div className="rounded-2xl border border-plug-border bg-plug-surface p-6 text-sm text-plug-muted">
          ✓ Nothing unusual. We watch for things like too many stamps in a short time and will flag them here.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {anomalies.map((flag) => {
            const isHigh = flag.severity === 'high';
            return (
              <article
                key={flag.id}
                className={`rounded-2xl border p-5 ${
                  isHigh
                    ? 'border-red-500/60 bg-red-950/30 text-white'
                    : 'border-yellow-500/50 bg-yellow-950/20 text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isHigh ? 'bg-red-500 text-white' : 'bg-yellow-400 text-black'
                    }`}
                  >
                    {flag.severity.toUpperCase()}
                  </span>
                  <span className="font-mono text-[11px] text-plug-muted">
                    Target: {flag.targetId.slice(0, 16)}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold">{flag.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-plug-muted">
                  {flag.description}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

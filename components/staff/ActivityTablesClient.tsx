'use client';

import { useMemo, useState } from 'react';
import type { RedemptionRow, StampRow } from '@/lib/contracts';
import { formatDateTimeInZone } from '@/lib/rules/display';

export type DateRangeFilter = 'all' | 'today' | '7d' | '30d';
export type StampSourceFilter = 'all' | 'nfc' | 'manual';

export const ACTIVITY_PAGE_SIZES = [10, 25, 50] as const;

export function isWithinDateRange(
  isoTimestamp: string,
  range: DateRangeFilter,
  timezone: string,
  now: Date = new Date(),
): boolean {
  if (range === 'all') return true;
  const target = new Date(isoTimestamp);
  const targetMs = target.getTime();
  if (Number.isNaN(targetMs)) return false;

  if (range === 'today') {
    const dayFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return dayFormatter.format(target) === dayFormatter.format(now);
  }

  const days = range === '7d' ? 7 : 30;
  const cutoffMs = now.getTime() - days * 24 * 60 * 60 * 1000;
  return targetMs >= cutoffMs;
}

export function filterStamps(
  stamps: StampRow[],
  options: {
    query: string;
    source: StampSourceFilter;
    dateRange: DateRangeFilter;
    tagLabels: Record<string, string>;
    timezone: string;
    now?: Date;
  },
): StampRow[] {
  const q = options.query.trim().toLowerCase();
  return stamps.filter((stamp) => {
    if (options.source !== 'all' && stamp.source !== options.source) {
      return false;
    }
    if (!isWithinDateRange(stamp.created_at, options.dateRange, options.timezone, options.now)) {
      return false;
    }
    if (!q) return true;

    const cardShort = stamp.customer_id.slice(0, 8).toLowerCase();
    const tagLabel = stamp.tag_id ? (options.tagLabels[stamp.tag_id] ?? '') : '';
    const haystack = [
      stamp.customer_id,
      cardShort,
      `#${cardShort}`,
      `card #${cardShort}`,
      stamp.tag_id ?? '',
      tagLabel,
      stamp.reason ?? '',
      stamp.staff_id ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export function filterRedemptions(
  redemptions: RedemptionRow[],
  options: {
    query: string;
    dateRange: DateRangeFilter;
    timezone: string;
    now?: Date;
  },
): RedemptionRow[] {
  const q = options.query.trim().toLowerCase();
  return redemptions.filter((redemption) => {
    if (!isWithinDateRange(redemption.created_at, options.dateRange, options.timezone, options.now)) {
      return false;
    }
    if (!q) return true;

    const cardShort = redemption.customer_id.slice(0, 8).toLowerCase();
    const haystack = [
      redemption.customer_id,
      cardShort,
      `#${cardShort}`,
      `card #${cardShort}`,
      redemption.staff_id,
      `${redemption.stamps_used} stamps`,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export interface PaginatedResult<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startIndex: number;
  endIndex: number;
}

export function paginateRows<T>(rows: T[], page: number, pageSize: number): PaginatedResult<T> {
  const safeSize = Math.max(1, pageSize);
  const totalItems = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safeSize;
  const end = Math.min(start + safeSize, totalItems);
  return {
    items: rows.slice(start, end),
    totalItems,
    totalPages,
    currentPage,
    startIndex: totalItems === 0 ? 0 : start + 1,
    endIndex: end,
  };
}

export interface ActivityTablesClientProps {
  stamps: StampRow[];
  redemptions: RedemptionRow[];
  tagLabels: Record<string, string>;
  timezone: string;
}

export function ActivityTablesClient({
  stamps,
  redemptions,
  tagLabels,
  timezone,
}: ActivityTablesClientProps) {
  // Latest stamps state
  const [stampQuery, setStampQuery] = useState('');
  const [stampSource, setStampSource] = useState<StampSourceFilter>('all');
  const [stampDateRange, setStampDateRange] = useState<DateRangeFilter>('all');
  const [stampPageSize, setStampPageSize] = useState<number>(10);
  const [stampPage, setStampPage] = useState<number>(1);

  // Latest rewards given state
  const [redemptionQuery, setRedemptionQuery] = useState('');
  const [redemptionDateRange, setRedemptionDateRange] = useState<DateRangeFilter>('all');
  const [redemptionPageSize, setRedemptionPageSize] = useState<number>(10);
  const [redemptionPage, setRedemptionPage] = useState<number>(1);

  const filteredStamps = useMemo(
    () =>
      filterStamps(stamps, {
        query: stampQuery,
        source: stampSource,
        dateRange: stampDateRange,
        tagLabels,
        timezone,
      }),
    [stamps, stampQuery, stampSource, stampDateRange, tagLabels, timezone],
  );

  const pagedStamps = useMemo(
    () => paginateRows(filteredStamps, stampPage, stampPageSize),
    [filteredStamps, stampPage, stampPageSize],
  );

  const filteredRedemptions = useMemo(
    () =>
      filterRedemptions(redemptions, {
        query: redemptionQuery,
        dateRange: redemptionDateRange,
        timezone,
      }),
    [redemptions, redemptionQuery, redemptionDateRange, timezone],
  );

  const pagedRedemptions = useMemo(
    () => paginateRows(filteredRedemptions, redemptionPage, redemptionPageSize),
    [filteredRedemptions, redemptionPage, redemptionPageSize],
  );

  const hasStampFilters =
    stampQuery.trim().length > 0 || stampSource !== 'all' || stampDateRange !== 'all';
  const hasRedemptionFilters =
    redemptionQuery.trim().length > 0 || redemptionDateRange !== 'all';

  return (
    <>
      {/* Section 2: Recent Stamps */}
      <section aria-label="Recent Stamps" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-plug-border pb-2">
          <h2 className="text-xl font-semibold text-white">Latest stamps</h2>
          <span className="text-sm text-plug-muted">
            {filteredStamps.length} {filteredStamps.length === 1 ? 'entry' : 'entries'}
            {stamps.length !== filteredStamps.length ? ` (of ${stamps.length})` : ''}
          </span>
        </div>

        {stamps.length === 0 ? (
          <div className="rounded-2xl border border-plug-border bg-plug-surface p-6 text-sm text-plug-muted">
            No stamps yet. They appear here as soon as a customer taps your card.
          </div>
        ) : (
          <div className="space-y-3">
            {/* Filters */}
            <div className="flex flex-col gap-2.5 rounded-2xl border border-plug-border bg-plug-surface p-3.5 sm:flex-row sm:flex-wrap sm:items-center">
              <input
                type="search"
                aria-label="Filter stamps"
                placeholder="Search Card #, tag, reason, or staff..."
                value={stampQuery}
                onChange={(e) => {
                  setStampQuery(e.target.value);
                  setStampPage(1);
                }}
                className="min-h-10 flex-1 min-w-[180px] rounded-xl border border-plug-border bg-plug-black px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:border-white focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter stamps by source"
                  value={stampSource}
                  onChange={(e) => {
                    setStampSource(e.target.value as StampSourceFilter);
                    setStampPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-plug-border bg-plug-black px-3 text-xs text-white focus:border-white focus:outline-none"
                >
                  <option value="all">All sources</option>
                  <option value="nfc">NFC only</option>
                  <option value="manual">Manual only</option>
                </select>

                <select
                  aria-label="Filter stamps by date range"
                  value={stampDateRange}
                  onChange={(e) => {
                    setStampDateRange(e.target.value as DateRangeFilter);
                    setStampPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-plug-border bg-plug-black px-3 text-xs text-white focus:border-white focus:outline-none"
                >
                  <option value="all">All dates</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>

                <select
                  aria-label="Stamps per page"
                  value={stampPageSize}
                  onChange={(e) => {
                    setStampPageSize(Number(e.target.value));
                    setStampPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-plug-border bg-plug-black px-3 text-xs text-white focus:border-white focus:outline-none"
                >
                  {ACTIVITY_PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </select>

                {hasStampFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setStampQuery('');
                      setStampSource('all');
                      setStampDateRange('all');
                      setStampPage(1);
                    }}
                    className="min-h-10 rounded-xl border border-plug-border px-3 text-xs font-medium text-neutral-300 hover:border-white hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {pagedStamps.items.length === 0 ? (
              <div className="rounded-2xl border border-plug-border bg-plug-surface p-6 text-sm text-plug-muted">
                No stamps match the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-plug-border bg-plug-surface">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-plug-border bg-plug-black text-xs font-medium text-plug-muted">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">How</th>
                      <th className="px-4 py-3">Details</th>
                      <th className="px-4 py-3">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-plug-border">
                    {pagedStamps.items.map((stamp) => (
                      <tr key={stamp.id} className="hover:bg-plug-elevated/60">
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-white block">
                            Card #{stamp.customer_id.slice(0, 8).toUpperCase()}
                          </span>
                          <span className="font-mono text-[10px] text-plug-muted block truncate max-w-[160px]">
                            {stamp.customer_id}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {stamp.source === 'nfc' ? (
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-plug-black">
                              NFC
                            </span>
                          ) : (
                            <span className="rounded-full border border-plug-border px-2.5 py-0.5 text-xs font-semibold text-white">
                              MANUAL
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {stamp.source === 'nfc' ? (
                            <span className="font-mono text-neutral-300">
                              {stamp.tag_id && tagLabels[stamp.tag_id] ? (
                                <>
                                  <span className="font-bold text-white">{tagLabels[stamp.tag_id]}</span>{' '}
                                  <span className="text-plug-muted text-[10px]">({stamp.tag_id})</span>
                                </>
                              ) : (
                                `Tag: ${stamp.tag_id || 'Unknown Tag'}`
                              )}
                            </span>
                          ) : (
                            <div>
                              <span className="font-mono text-[11px] text-neutral-200">
                                Reason: &ldquo;{stamp.reason || 'None'}&rdquo;
                              </span>
                              {stamp.staff_id && (
                                <span className="font-mono text-[10px] text-plug-muted block">
                                  Staff: {stamp.staff_id.slice(0, 8).toUpperCase()}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-plug-muted whitespace-nowrap">
                          {formatDateTimeInZone(stamp.created_at, timezone)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {pagedStamps.totalItems > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-plug-muted">
                <span>
                  Showing {pagedStamps.startIndex}–{pagedStamps.endIndex} of {pagedStamps.totalItems}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagedStamps.currentPage <= 1}
                    onClick={() => setStampPage((p) => Math.max(1, p - 1))}
                    className="min-h-9 rounded-xl border border-plug-border bg-plug-surface px-3 font-medium text-white transition-colors hover:border-white disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-[11px] text-neutral-300">
                    Page {pagedStamps.currentPage} of {pagedStamps.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagedStamps.currentPage >= pagedStamps.totalPages}
                    onClick={() => setStampPage((p) => Math.min(pagedStamps.totalPages, p + 1))}
                    className="min-h-9 rounded-xl border border-plug-border bg-plug-surface px-3 font-medium text-white transition-colors hover:border-white disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 3: Recent Redemptions */}
      <section aria-label="Recent Redemptions" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-plug-border pb-2">
          <h2 className="text-xl font-semibold text-white">Latest rewards given</h2>
          <span className="text-sm text-plug-muted">
            {filteredRedemptions.length} {filteredRedemptions.length === 1 ? 'entry' : 'entries'}
            {redemptions.length !== filteredRedemptions.length ? ` (of ${redemptions.length})` : ''}
          </span>
        </div>

        {redemptions.length === 0 ? (
          <div className="rounded-2xl border border-plug-border bg-plug-surface p-6 text-sm text-plug-muted">
            No rewards given yet. When staff redeem a reward it shows up here.
          </div>
        ) : (
          <div className="space-y-3">
            {/* Filters */}
            <div className="flex flex-col gap-2.5 rounded-2xl border border-plug-border bg-plug-surface p-3.5 sm:flex-row sm:flex-wrap sm:items-center">
              <input
                type="search"
                aria-label="Filter rewards"
                placeholder="Search Card # or staff ID..."
                value={redemptionQuery}
                onChange={(e) => {
                  setRedemptionQuery(e.target.value);
                  setRedemptionPage(1);
                }}
                className="min-h-10 flex-1 min-w-[180px] rounded-xl border border-plug-border bg-plug-black px-3 py-1.5 text-xs text-white placeholder-neutral-500 focus:border-white focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter rewards by date range"
                  value={redemptionDateRange}
                  onChange={(e) => {
                    setRedemptionDateRange(e.target.value as DateRangeFilter);
                    setRedemptionPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-plug-border bg-plug-black px-3 text-xs text-white focus:border-white focus:outline-none"
                >
                  <option value="all">All dates</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 days</option>
                  <option value="30d">Last 30 days</option>
                </select>

                <select
                  aria-label="Rewards per page"
                  value={redemptionPageSize}
                  onChange={(e) => {
                    setRedemptionPageSize(Number(e.target.value));
                    setRedemptionPage(1);
                  }}
                  className="min-h-10 rounded-xl border border-plug-border bg-plug-black px-3 text-xs text-white focus:border-white focus:outline-none"
                >
                  {ACTIVITY_PAGE_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </select>

                {hasRedemptionFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setRedemptionQuery('');
                      setRedemptionDateRange('all');
                      setRedemptionPage(1);
                    }}
                    className="min-h-10 rounded-xl border border-plug-border px-3 text-xs font-medium text-neutral-300 hover:border-white hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {pagedRedemptions.items.length === 0 ? (
              <div className="rounded-2xl border border-plug-border bg-plug-surface p-6 text-sm text-plug-muted">
                No rewards match the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-plug-border bg-plug-surface">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-plug-border bg-plug-black text-xs font-medium text-plug-muted">
                    <tr>
                      <th className="px-4 py-3">Stamps used</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Given by</th>
                      <th className="px-4 py-3">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-plug-border">
                    {pagedRedemptions.items.map((redemption) => (
                      <tr key={redemption.id} className="hover:bg-plug-elevated/60">
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-plug-black">
                            {redemption.stamps_used} STAMPS
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-white block">
                            Card #{redemption.customer_id.slice(0, 8).toUpperCase()}
                          </span>
                          <span className="font-mono text-[10px] text-plug-muted block truncate max-w-[160px]">
                            {redemption.customer_id}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-neutral-300">
                          {redemption.staff_id}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-plug-muted whitespace-nowrap">
                          {formatDateTimeInZone(redemption.created_at, timezone)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {pagedRedemptions.totalItems > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-plug-muted">
                <span>
                  Showing {pagedRedemptions.startIndex}–{pagedRedemptions.endIndex} of{' '}
                  {pagedRedemptions.totalItems}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagedRedemptions.currentPage <= 1}
                    onClick={() => setRedemptionPage((p) => Math.max(1, p - 1))}
                    className="min-h-9 rounded-xl border border-plug-border bg-plug-surface px-3 font-medium text-white transition-colors hover:border-white disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <span className="font-mono text-[11px] text-neutral-300">
                    Page {pagedRedemptions.currentPage} of {pagedRedemptions.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pagedRedemptions.currentPage >= pagedRedemptions.totalPages}
                    onClick={() =>
                      setRedemptionPage((p) => Math.min(pagedRedemptions.totalPages, p + 1))
                    }
                    className="min-h-9 rounded-xl border border-plug-border bg-plug-surface px-3 font-medium text-white transition-colors hover:border-white disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}

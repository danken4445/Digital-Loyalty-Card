import { ActivityTablesClient } from '@/components/staff/ActivityTablesClient';
import { StaffPageShell } from '@/components/staff/StaffPageShell';
import { enforceStaffPageAccess, getStaffActivityDashboardData } from '@/lib/auth/staff';
import { SHOP_CONFIG } from '@/lib/config';
import { ROUTES } from '@/lib/contracts';
import { formatDateTimeInZone } from '@/lib/rules/display';
import { getTenantById } from '@/lib/tenants/context';

export default async function StaffActivityPage() {
  const staff = await enforceStaffPageAccess(ROUTES.staff.activity);
  const activity = await getStaffActivityDashboardData();
  const timezone = (await getTenantById(staff.tenantId))?.settings.timezone ?? SHOP_CONFIG.timezone;

  const tagLabels: Record<string, string> = {};
  if (activity.tags) {
    for (const t of activity.tags) {
      if (t.label) tagLabels[t.id] = t.label;
    }
  }

  return (
    <StaffPageShell
      staff={staff}
      currentPath={ROUTES.staff.activity}
      title="Activity"
      headerLabel="Activity & Audit Header"
      description="Who got stamps and rewards today, plus anything that looks unusual. Times are in your shop's timezone."
      activityWarningCount={activity.anomalies.length}
    >
      <div className="space-y-12">
        {/* Section 1: Anomaly Flags */}
        <section aria-label="Anomaly Flags" className="space-y-4">
          <div className="flex items-center justify-between border-b border-plug-border pb-2">
            <h2 className="text-xl font-semibold text-white">Anything unusual</h2>
            <span className="text-sm text-plug-muted">
              {activity.anomalies.length === 0 ? 'All clear' : `${activity.anomalies.length} to look at`}
            </span>
          </div>

          {activity.anomalies.length === 0 ? (
            <div className="rounded-2xl border border-plug-border bg-plug-surface p-6 text-sm text-plug-muted">
              ✓ Nothing unusual. We watch for things like too many stamps in a short time and will flag them here.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {activity.anomalies.map((flag) => {
                const isHigh = flag.severity === 'high';
                return (
                  <article
                    key={flag.id}
                    className={`rounded-2xl border p-5 ${isHigh
                        ? 'border-red-500/60 bg-red-950/30 text-white'
                        : 'border-yellow-500/50 bg-yellow-950/20 text-white'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${isHigh ? 'bg-red-500 text-white' : 'bg-yellow-400 text-black'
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

        {/* Sections 2 & 3: Recent Stamps & Recent Redemptions (with filters & pagination) */}
        <ActivityTablesClient
          stamps={activity.stamps}
          redemptions={activity.redemptions}
          tagLabels={tagLabels}
          timezone={timezone}
        />

        {/* Section 4: Audit Log Viewer */}
        <section aria-label="Audit Log Viewer">
          <details className="group space-y-4">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between border-b border-plug-border pb-2 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-xl font-semibold text-white">Full staff record</span>
                <span className="block text-sm text-plug-muted">Every change, for your records. Most owners rarely need this.</span>
              </span>
              <span className="text-sm text-plug-muted group-open:hidden">Show</span>
              <span className="hidden text-sm text-plug-muted group-open:inline">Hide</span>
            </summary>

          {activity.auditLogs.length === 0 ? (
            <div className="rounded-2xl border border-plug-border bg-plug-surface p-6 text-sm text-plug-muted">
              Nothing recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-plug-border bg-plug-surface">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-plug-border bg-plug-black text-xs font-medium text-plug-muted">
                  <tr>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Detail (JSON)</th>
                    <th className="px-4 py-3">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-plug-border">
                  {activity.auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-plug-elevated/60">
                      <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-plug-muted whitespace-nowrap">
                        {log.actor ? log.actor.slice(0, 8).toUpperCase() : 'SYSTEM'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-neutral-300 whitespace-nowrap">
                        {log.target ? log.target.slice(0, 16) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        {log.detail ? (
                          <pre className="max-w-xs overflow-x-auto rounded-lg border border-plug-border bg-plug-black p-2 font-mono text-[11px] text-neutral-300">
                            {JSON.stringify(log.detail, null, 1)}
                          </pre>
                        ) : (
                          <span className="text-plug-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-plug-muted whitespace-nowrap">
                        {formatDateTimeInZone(log.created_at, timezone)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </details>
        </section>
      </div>
    </StaffPageShell>
  );
}

import { ActivityAnomaliesSection } from '@/components/staff/ActivityAnomaliesSection';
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
        {/* Section 1: Anomaly Flags (with Clear all button) */}
        <ActivityAnomaliesSection initialAnomalies={activity.anomalies} />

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

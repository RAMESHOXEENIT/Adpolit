import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getRecentMetricEvents } from "@/lib/monitoring";

export default async function AdminLogsPage() {
  const { events, tableUnavailable } = await getRecentMetricEvents(20);

  return (
    <div className="admin-dashboard space-y-6">
      <section>
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Monitoring</p>
          <h2 className="mt-1 text-lg font-semibold">Recent system metrics</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Review recent platform events and system health metrics.
          </p>
        </div>
        {tableUnavailable && (
          <div
            role="status"
            className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300"
          >
            The monitoring table is missing from the database. Apply the pending Supabase
            migration with <code className="font-mono">npx supabase db push</code> to enable
            system metrics.
          </div>
        )}
        <div className="admin-table-surface overflow-x-auto rounded-2xl border border-border/70 bg-card shadow-[var(--shadow-card)]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                <TableHead>Value</TableHead>
                <TableHead>Recorded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground">
                    No system metrics recorded yet.
                  </TableCell>
                </TableRow>
              )}
              {events.map((event) => (
                <TableRow key={event.id}>
                  <TableCell className="font-mono text-xs">{event.metric}</TableCell>
                  <TableCell>{event.value}</TableCell>
                  <TableCell>{new Date(event.recorded_at).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}

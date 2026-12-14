import { Award, Bell, CalendarCheck, Inbox, Users } from 'lucide-react';

export interface AdminOverviewData {
  totalRegistrations: number;
  presentCount: number;
  absentCount: number;
  pendingCount: number;
  scoredCount: number;
  totalEvents: number;
  openEvents: number;
  unreadContacts: number;
  publishedAnnouncements: number;
  categoryBreakdown: { category: string; count: number }[];
  departmentBreakdown: { department: string; count: number }[];
}

export function AdminOverviewTab({ overview }: { overview: AdminOverviewData | null }) {
  if (!overview) {
    return (
      <div className="stage-glass rounded-2xl border border-white/10 p-10 text-center text-sm text-slate-400">
        Loading festival analytics...
      </div>
    );
  }

  const maxCat = Math.max(1, ...overview.categoryBreakdown.map((c) => c.count));
  const maxDept = Math.max(1, ...overview.departmentBreakdown.map((d) => d.count));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Total Entries',
            value: overview.totalRegistrations,
            sub: `${overview.presentCount} checked in · ${overview.pendingCount} pending`,
            icon: Users,
            accent: 'text-amber-300',
          },
          {
            label: 'Scored Entries',
            value: overview.scoredCount,
            sub: 'Judged & recorded internally',
            icon: Award,
            accent: 'text-emerald-300',
          },
          {
            label: 'Open Event Portals',
            value: `${overview.openEvents}/${overview.totalEvents}`,
            sub: 'Active competitions',
            icon: CalendarCheck,
            accent: 'text-violet-300',
          },
          {
            label: 'Live Bulletins',
            value: overview.publishedAnnouncements,
            sub: 'Visible on notice board',
            icon: Bell,
            accent: 'text-fuchsia-300',
          },
          {
            label: 'Unread Inquiries',
            value: overview.unreadContacts,
            sub: 'Contact desk messages',
            icon: Inbox,
            accent: 'text-rose-300',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="stage-glass rounded-2xl border border-white/10 p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">{card.label}</p>
                <Icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <p className={`font-display text-3xl font-extrabold tabular-nums mt-2 ${card.accent}`}>
                {card.value}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">{card.sub}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="stage-glass rounded-2xl border border-white/10 p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-white">Registrations by Wing</h2>
          {overview.categoryBreakdown.length === 0 ? (
            <p className="text-sm text-slate-400">No registrations recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {overview.categoryBreakdown.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-200 font-medium">{item.category}</span>
                    <span className="font-mono text-amber-300 tabular-nums">{item.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-amber-400"
                      style={{ width: `${Math.round((item.count / maxCat) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="stage-glass rounded-2xl border border-white/10 p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-white">Top Participating Departments</h2>
          {overview.departmentBreakdown.length === 0 ? (
            <p className="text-sm text-slate-400">No department data yet.</p>
          ) : (
            <div className="space-y-3">
              {overview.departmentBreakdown.map((item) => (
                <div key={item.department} className="space-y-1">
                  <div className="flex justify-between text-xs gap-2">
                    <span className="text-slate-200 font-medium truncate">{item.department}</span>
                    <span className="font-mono text-violet-300 tabular-nums shrink-0">
                      {item.count}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-400"
                      style={{ width: `${Math.round((item.count / maxDept) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

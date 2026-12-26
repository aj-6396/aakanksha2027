import { useEffect, useState } from 'react';
import { Code2, Mail, Phone } from 'lucide-react';
import { TEAM_MEMBERS, TeamMemberRecord } from '../data/events';
import { SafeImage } from '../components/SafeImage';

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function TeamPage() {
  const [leadership, setLeadership] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.leadership.map((m) => ({ ...m, groupType: 'leadership' }))
  );
  const [advisors, setAdvisors] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.advisors.map((m) => ({ ...m, groupType: 'advisors' }))
  );
  const [webTeam, setWebTeam] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.web.map((m) => ({ ...m, groupType: 'web' }))
  );
  const [students, setStudents] = useState<TeamMemberRecord[]>(
    TEAM_MEMBERS.students.map((m) => ({ ...m, groupType: 'students' }))
  );

  useEffect(() => {
    fetch('/api/team')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            leadership?: TeamMemberRecord[];
            advisors?: TeamMemberRecord[];
            web?: TeamMemberRecord[];
            students?: TeamMemberRecord[];
          } | null
        ) => {
          if (!data) return;
          if (data.leadership && data.leadership.length > 0) setLeadership(data.leadership);
          if (data.advisors && data.advisors.length > 0) setAdvisors(data.advisors);
          if (data.web && data.web.length > 0) setWebTeam(data.web);
          if (data.students && data.students.length > 0) setStudents(data.students);
        }
      )
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      <div className="space-y-3 max-w-2xl">
        <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
          Organizing Committee
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
          Leadership & Student Secretariat
        </h1>
        <p className="text-sm sm:text-base text-slate-300">
          Faculty patrons, advisors, and student coordinators from the Institute of Science, Banaras Hindu University powering AAKANKSHA 2027.
        </p>
      </div>

      {/* Institute Leadership & Advisors */}
      <section className="space-y-6">
        <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
          Institute of Science Patrons & Advisors
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...leadership, ...advisors].map((member) => (
            <div
              key={`${member.groupType}-${member.name}`}
              className="stage-glass flex items-center gap-4 p-5 border border-white/10 rounded-2xl hover:border-amber-400/40 transition-colors"
            >
              <div className="w-16 h-16 rounded-full overflow-hidden bg-[#131426] border border-white/15 shrink-0">
                <SafeImage
                  src={member.image}
                  alt={member.name}
                  className="w-full h-full object-cover object-top"
                  fallbackLabel={member.name}
                />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p
                  className={`text-xs font-semibold ${
                    member.groupType === 'advisors' ? 'text-amber-300' : 'text-violet-300'
                  }`}
                >
                  {member.role}
                </p>
                <h3 className="font-display text-base font-bold text-white truncate">
                  {member.name}
                </h3>
                <p className="text-xs text-slate-400 truncate">{member.dept}</p>
                {member.email && (
                  <a
                    href={`mailto:${member.email}`}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-amber-300 pt-1"
                  >
                    <Mail className="w-3 h-3" /> {member.email}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Web Team */}
      {webTeam.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <h2 className="font-display text-xl font-bold text-white inline-flex items-center gap-2">
              <Code2 className="w-5 h-5 text-violet-400" />
              Web Team
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {webTeam.map((member) => (
              <div
                key={`${member.groupType}-${member.name}`}
                className="stage-glass flex items-center gap-4 p-5 border border-white/10 rounded-2xl hover:border-violet-400/40 transition-colors"
              >
                <div className="w-16 h-16 rounded-full overflow-hidden bg-gradient-to-br from-violet-600/30 to-fuchsia-600/20 border border-violet-400/30 shrink-0 flex items-center justify-center">
                  {member.image ? (
                    <SafeImage
                      src={member.image}
                      alt={member.name}
                      className="w-full h-full object-cover object-top"
                      fallbackLabel={member.name}
                    />
                  ) : (
                    <span className="font-display text-lg font-bold text-amber-300 tracking-wide">
                      {getInitials(member.name)}
                    </span>
                  )}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-violet-300">{member.role}</p>
                  <h3 className="font-display text-base font-bold text-white truncate">
                    {member.name}
                  </h3>
                  <p className="text-xs text-slate-400">{member.dept}</p>
                  {member.email && (
                    <a
                      href={`mailto:${member.email}`}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-amber-300 pt-1"
                    >
                      <Mail className="w-3 h-3" /> {member.email}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Student Organizing Team */}
      <section className="space-y-6">
        <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
          Student Organizing Team
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {students.map((member) => (
            <div
              key={member.name}
              className="stage-glass p-5 border border-white/10 rounded-2xl flex flex-col items-center text-center space-y-3 hover:border-violet-400/40 transition-colors"
            >
              <div className="w-24 h-24 rounded-full overflow-hidden bg-[#131426] border-2 border-violet-400/30">
                <SafeImage
                  src={member.image}
                  alt={member.name}
                  className="w-full h-full object-cover object-top"
                  fallbackLabel={member.name}
                />
              </div>
              <div className="space-y-1 min-w-0 w-full">
                <p className="text-xs font-semibold text-amber-300 leading-snug">{member.role}</p>
                <h3 className="font-display text-base font-bold text-white">{member.name}</h3>
                <p className="text-xs text-slate-400">{member.dept}</p>
                {member.email && (
                  <a
                    href={`mailto:${member.email}`}
                    className="inline-flex items-center justify-center gap-1 text-[11px] text-slate-300 hover:text-amber-300 pt-1 max-w-full truncate"
                    title={member.email}
                  >
                    <Mail className="w-3 h-3 text-violet-400 shrink-0" />
                    <span className="truncate">{member.email}</span>
                  </a>
                )}
                {member.phone && (
                  <p className="inline-flex items-center justify-center gap-1 text-xs text-slate-300 tabular-nums pt-0.5">
                    <Phone className="w-3 h-3 text-violet-400" />
                    {member.phone}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

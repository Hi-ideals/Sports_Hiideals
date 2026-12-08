import { Link } from 'react-router-dom';
import { Pencil, Trash2, RefreshCcw, Radio, CalendarClock } from 'lucide-react';
import Button from '../../../components/ui/Button';
import TeamAvatar from '../../../components/TeamAvatar';
import { MatchStatusBadge } from '../../../components/ui/StatusBadge';
import { STAGE_LABELS, formatDateTime } from '../../../utils/format';

export default function MatchesTable({ matches, showTournament = false, isAdmin, onEdit, onStatus, onDelete }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            <th className="table-th">Code</th>
            <th className="table-th">Fixture</th>
            {showTournament && <th className="table-th">Tournament</th>}
            <th className="table-th">Scheduled</th>
            <th className="table-th">Stage</th>
            <th className="table-th">Status</th>
            {isAdmin && <th className="table-th text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {matches.map((m) => (
            <tr key={m.id} className="hover:bg-slate-50">
              <td className="table-td font-mono text-xs font-semibold">
                <Link
                  to={`/admin/matches/${m.id}`}
                  className="rounded-md bg-violet-50 px-2 py-1 font-bold text-violet-700 ring-1 ring-violet-100 transition hover:bg-aurora hover:text-white hover:ring-transparent"
                >
                  {m.match_code}
                </Link>
                {m.broadcast_count > 0 && (
                  <span className="ml-1.5 inline-grid size-5 place-items-center rounded-full bg-rose-50 align-middle text-live ring-1 ring-rose-100" title="Broadcast linked">
                    <Radio className="size-3" />
                  </span>
                )}
              </td>
              <td className="table-td">
                <div className="flex items-center gap-2">
                  <TeamAvatar team={m.team_a} size="size-8" className="shadow-sm" />
                  <span className="font-semibold text-slate-900">{m.team_a.short_name}</span>
                  <span className="font-display text-[10px] font-black text-slate-300 italic">VS</span>
                  <span className="font-semibold text-slate-900">{m.team_b.short_name}</span>
                  <TeamAvatar team={m.team_b} size="size-8" className="shadow-sm" />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {m.team_a.name} vs {m.team_b.name}
                </p>
              </td>
              {showTournament && <td className="table-td text-xs">{m.tournament_name}</td>}
              <td className="table-td text-xs">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <CalendarClock className="size-3.5 text-glow-violet" />
                  {formatDateTime(m.scheduled_at)}
                </span>
              </td>
              <td className="table-td">
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{STAGE_LABELS[m.stage]}</span>
              </td>
              <td className="table-td">
                <MatchStatusBadge status={m.match_status} />
                {m.status_reason && (
                  <p className="mt-1 max-w-48 truncate text-xs text-slate-500" title={m.status_reason}>
                    {m.status_reason}
                  </p>
                )}
              </td>
              {isAdmin && (
                <td className="table-td text-right">
                  <div className="inline-flex gap-1">
                    <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${m.match_code}`} onClick={() => onEdit(m)} />
                    <Button size="sm" variant="ghost" icon={RefreshCcw} aria-label={`Change status of ${m.match_code}`} title="Change status" onClick={() => onStatus(m)} />
                    <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${m.match_code}`} onClick={() => onDelete(m)} />
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bell,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  FileCheck,
  FileText,
  MessageSquare,
  Plus,
  Send,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  listAnnouncements,
  listBusinessOrgs,
  listLeaveRequests,
  listOrgSchedules,
  listOrgTasks,
  submitLeaveRequest,
  updateTaskProgress,
} from '../../services/businessService';
import type {
  AppSection,
  BusinessAnnouncement,
  BusinessOrg,
  BusinessTask,
  LeaveRequest,
  WorkSchedule,
} from '../../types/models';

interface WorkSectionProps {
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onBack?: () => void;
}

export function WorkSection({ onOpenSection, onBack }: WorkSectionProps) {
  const { user, profile } = useAuth();
  const { t } = useLanguage();

  const [orgs, setOrgs] = useState<BusinessOrg[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [tab, setTab] = useState<'tasks' | 'schedules' | 'leaves' | 'announcements'>('tasks');

  const [tasks, setTasks] = useState<BusinessTask[]>([]);
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [announcements, setAnnouncements] = useState<BusinessAnnouncement[]>([]);

  // Leave modal state
  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveRequest['leaveType']>('vacation');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    listBusinessOrgs(user?.uid).then((list) => {
      setOrgs(list);
      if (list[0] && !selectedOrgId) setSelectedOrgId(list[0].id);
    });
  }, [user?.uid, selectedOrgId]);

  useEffect(() => {
    if (!selectedOrgId) return;
    Promise.all([
      listOrgTasks(selectedOrgId),
      listOrgSchedules(selectedOrgId),
      listLeaveRequests(selectedOrgId),
      listAnnouncements(selectedOrgId),
    ]).then(([tList, sList, lList, aList]) => {
      setTasks(tList);
      setSchedules(sList);
      setLeaves(lList);
      setAnnouncements(aList);
    });
  }, [selectedOrgId]);

  const activeOrg = orgs.find((o) => o.id === selectedOrgId) || orgs[0] || null;

  const handleSubmitLeave = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedOrgId) return;
    const req = await submitLeaveRequest(profile, selectedOrgId, {
      department: activeOrg?.departments[0] || 'Operations',
      leaveType,
      startDate,
      endDate,
      reason: reason.trim(),
    });
    setLeaves((prev) => [req, ...prev]);
    setLeaveModal(false);
    setReason('');
    setFeedback('Leave request submitted to management for review.');
  };

  const handleUpdateStatus = async (taskId: string, status: any, pct: number) => {
    await updateTaskProgress(taskId, status, pct);
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status, progressPct: pct } : t)),
    );
    setFeedback('Task status updated successfully.');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      {/* Header Banner with Back button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="w-10 h-10 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <Briefcase className="w-6 h-6 text-[#E5484D]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100">
                DIEUDONNE Work – Employee Workspace
              </h1>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Assigned tasks, deadlines, shift hours, leave applications, and department announcements.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {orgs.length > 0 && (
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 font-semibold text-xs border border-transparent focus:border-[#E5484D] outline-none"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  🏢 {o.name}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => onOpenSection('chat')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            Work Chat
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          {feedback}
        </div>
      )}

      {/* Employee Quick Info Badge */}
      <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center font-bold">
            <User className="w-6 h-6" />
          </div>
          <div>
            <div className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              {profile?.displayName || 'Employee Member'}
            </div>
            <div className="text-xs text-zinc-500">
              {activeOrg?.name} · Verified Active Staff
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setLeaveModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Request Time Off
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'tasks', label: `📋 Assigned Tasks (${tasks.length})` },
            { id: 'schedules', label: `🕒 Work Schedules (${schedules.length})` },
            { id: 'leaves', label: `🏖️ Leave Requests (${leaves.length})` },
            { id: 'announcements', label: `📢 Company Updates (${announcements.length})` },
          ] as const
        ).map((tItem) => (
          <button
            key={tItem.id}
            onClick={() => setTab(tItem.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              tab === tItem.id
                ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110]'
                : 'bg-white dark:bg-[#141417] text-zinc-600 dark:text-zinc-400 hover:text-[#111110] dark:hover:text-zinc-100 border border-[#E6E6E1] dark:border-zinc-800'
            }`}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      {/* Tasks Tab */}
      {tab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              My Actionable Tasks
            </h2>
          </div>

          {tasks.length === 0 ? (
            <div className="py-12 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl text-xs text-zinc-500">
              No tasks currently assigned to your department.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tasks.map((task) => (
                <div key={task.id} className="p-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#E5484D]/10 text-[#E5484D]">
                        {task.department}
                      </span>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                        task.status === 'completed' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                      }`}>
                        {task.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">
                      {task.title}
                    </h3>
                    <p className="text-xs text-zinc-500 line-clamp-3">{task.description}</p>
                    <div className="text-xs text-zinc-500">Deadline: <strong>{task.deadline}</strong></div>
                  </div>

                  <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span>Completion:</span>
                      <span className="font-mono-num font-bold">{task.progressPct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-[#E5484D] rounded-full transition-all"
                        style={{ width: `${task.progressPct}%` }}
                      />
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <button
                        onClick={() => handleUpdateStatus(task.id, 'in_progress', 50)}
                        className="flex-1 py-1 text-[11px] font-semibold rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        In Progress
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(task.id, 'completed', 100)}
                        className="flex-1 py-1 text-[11px] font-semibold rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        Complete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Schedules Tab */}
      {tab === 'schedules' && (
        <div className="space-y-4">
          <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
            Work Schedule & Shift Calendar
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schedules.map((sch) => (
              <div key={sch.id} className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-2 text-xs">
                <div className="font-bold text-sm text-[#111110] dark:text-zinc-100">{sch.displayName}</div>
                <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <Calendar className="w-4 h-4 text-[#E5484D]" />
                  <span>{sch.dayOfWeek}</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <Clock className="w-4 h-4 text-[#E5484D]" />
                  <span>Shift: {sch.shiftStart} – {sch.shiftEnd}</span>
                </div>
                {sch.notes && <p className="text-zinc-500">{sch.notes}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Leaves Tab */}
      {tab === 'leaves' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              Leave Requests & Approvals
            </h2>
            <button
              onClick={() => setLeaveModal(true)}
              className="px-3.5 py-1.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold cursor-pointer"
            >
              + New Request
            </button>
          </div>

          {leaves.length === 0 ? (
            <div className="py-12 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl text-xs text-zinc-500">
              No leave requests filed yet.
            </div>
          ) : (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl divide-y divide-[#E6E6E1] dark:divide-zinc-800">
              {leaves.map((l) => (
                <div key={l.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold capitalize text-sm text-[#111110] dark:text-zinc-100">
                      {l.leaveType} Leave
                    </div>
                    <div className="text-zinc-500 mt-0.5">
                      {l.startDate} to {l.endDate} · {l.reason}
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase ${
                    l.status === 'approved' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                  }`}>
                    {l.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Announcements Tab */}
      {tab === 'announcements' && (
        <div className="space-y-4">
          <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
            Company Updates & Memorandums
          </h2>
          <div className="space-y-3">
            {announcements.map((ann) => (
              <div key={ann.id} className="p-5 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-[#111110] dark:text-zinc-100">{ann.title}</h3>
                  <span className="text-[10px] text-zinc-400">By {ann.authorName}</span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{ann.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Leave Application Modal */}
      {leaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Apply for Leave / Time Off</h3>
            <form onSubmit={handleSubmitLeave} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Leave Type</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                >
                  <option value="vacation">Paid Vacation</option>
                  <option value="sick">Sick Leave</option>
                  <option value="personal">Personal Leave</option>
                  <option value="emergency">Family Emergency</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Reason & Notes</label>
                <textarea
                  rows={2}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason for requesting time off..."
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeaveModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

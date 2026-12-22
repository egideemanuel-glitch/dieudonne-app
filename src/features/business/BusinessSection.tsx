import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle,
  Clock,
  DollarSign,
  FileText,
  Filter,
  Plus,
  Search,
  Shield,
  TrendingUp,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  addOrgFinancialEntry,
  addOrgMember,
  addWorkSchedule,
  createAnnouncement,
  createBusinessOrg,
  createOrgTask,
  listAnnouncements,
  listBusinessOrgs,
  listOrgFinancials,
  listOrgMembers,
  listOrgSchedules,
  listOrgTasks,
  updateTaskProgress,
} from '../../services/businessService';
import type {
  AppSection,
  BusinessAnnouncement,
  BusinessFinancialEntry,
  BusinessMember,
  BusinessOrg,
  BusinessTask,
  WorkSchedule,
} from '../../types/models';
import { formatCount } from '../../utils/format';

interface BusinessSectionProps {
  onOpenSection: (section: AppSection, focusId?: string) => void;
  onBack?: () => void;
}

export function BusinessSection({ onOpenSection, onBack }: BusinessSectionProps) {
  const { user, profile, requireAuth } = useAuth();
  const { t } = useLanguage();

  const [orgs, setOrgs] = useState<BusinessOrg[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [tab, setTab] = useState<'overview' | 'tasks' | 'employees' | 'schedules' | 'announcements' | 'financials'>('overview');
  
  // Data for selected org
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [tasks, setTasks] = useState<BusinessTask[]>([]);
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);
  const [announcements, setAnnouncements] = useState<BusinessAnnouncement[]>([]);
  const [financials, setFinancials] = useState<BusinessFinancialEntry[]>([]);

  // Modals & form state
  const [newOrgModal, setNewOrgModal] = useState(false);
  const [newTaskModal, setNewTaskModal] = useState(false);
  const [newMemberModal, setNewMemberModal] = useState(false);
  const [newScheduleModal, setNewScheduleModal] = useState(false);
  const [newAnnModal, setNewAnnModal] = useState(false);
  const [newFinModal, setNewFinModal] = useState(false);

  // Form inputs
  const [orgName, setOrgName] = useState('');
  const [orgCategory, setOrgCategory] = useState('Tech & Software');
  const [orgDesc, setOrgDesc] = useState('');
  const [orgDepts, setOrgDepts] = useState('Executive, Engineering, Operations, Marketing');
  const [feedback, setFeedback] = useState('');

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDept, setTaskDept] = useState('');
  const [taskDeadline, setTaskDeadline] = useState('');
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');

  // Member form
  const [memName, setMemName] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memRole, setMemRole] = useState<'boss' | 'manager' | 'employee'>('employee');
  const [memDept, setMemDept] = useState('');
  const [memTitle, setMemTitle] = useState('');
  const [memSalary, setMemSalary] = useState(2500);

  // Financial form
  const [finType, setFinType] = useState<'income' | 'expense'>('income');
  const [finCat, setFinCat] = useState('Service Revenue');
  const [finAmount, setFinAmount] = useState(1200);
  const [finDesc, setFinDesc] = useState('');
  const [finRef, setFinRef] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [annPinned, setAnnPinned] = useState(false);

  // Schedule form
  const [schName, setSchName] = useState('');
  const [schDept, setSchDept] = useState('');
  const [schDays, setSchDays] = useState('Monday – Friday');
  const [schStart, setSchStart] = useState('08:00');
  const [schEnd, setSchEnd] = useState('17:00');
  const [schNotes, setSchNotes] = useState('');

  // Load Orgs
  useEffect(() => {
    listBusinessOrgs(user?.uid).then((list) => {
      setOrgs(list);
      if (list[0] && !selectedOrgId) {
        setSelectedOrgId(list[0].id);
      }
    });
  }, [user?.uid, selectedOrgId]);

  // Load selected org details
  useEffect(() => {
    if (!selectedOrgId) return;
    Promise.all([
      listOrgMembers(selectedOrgId),
      listOrgTasks(selectedOrgId),
      listOrgSchedules(selectedOrgId),
      listAnnouncements(selectedOrgId),
      listOrgFinancials(selectedOrgId),
    ]).then(([mList, tList, sList, aList, fList]) => {
      setMembers(mList);
      setTasks(tList);
      setSchedules(sList);
      setAnnouncements(aList);
      setFinancials(fList);
    });
  }, [selectedOrgId]);

  const activeOrg = orgs.find((o) => o.id === selectedOrgId) || orgs[0] || null;

  const handleCreateOrg = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile) return;
    if (!orgName.trim()) return;
    const depts = orgDepts.split(',').map((d) => d.trim()).filter(Boolean);
    const created = await createBusinessOrg(profile, {
      name: orgName.trim(),
      category: orgCategory,
      description: orgDesc.trim(),
      departments: depts,
      ownerEmail: user?.email || undefined,
    });
    setOrgs((prev) => [created, ...prev]);
    setSelectedOrgId(created.id);
    setNewOrgModal(false);
    setFeedback(`Business organisation "${created.name}" registered successfully.`);
    setOrgName('');
    setOrgDesc('');
  };

  const handleCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedOrgId) return;
    const created = await createOrgTask(selectedOrgId, profile, {
      title: taskTitle.trim(),
      description: taskDesc.trim(),
      assignedToUid: taskAssignee || 'all',
      assignedToName: taskAssignee || 'Team Member',
      department: taskDept || (activeOrg?.departments[0] || 'General'),
      deadline: taskDeadline || '2026-12-31',
      priority: taskPriority,
    });
    setTasks((prev) => [created, ...prev]);
    setNewTaskModal(false);
    setTaskTitle('');
    setTaskDesc('');
    setFeedback('Task assigned and notified to the workspace.');
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId) return;
    const mem = await addOrgMember(selectedOrgId, {
      displayName: memName.trim(),
      email: memEmail.trim(),
      role: memRole,
      department: memDept || (activeOrg?.departments[0] || 'General'),
      title: memTitle.trim() || 'Specialist',
      salaryMonthlyUsd: Number(memSalary) || 2000,
    });
    setMembers((prev) => [mem, ...prev]);
    setNewMemberModal(false);
    setMemName('');
    setMemEmail('');
    setFeedback(`Added ${mem.displayName} to organization roster.`);
  };

  const handleAddFinancial = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId) return;
    const entry = await addOrgFinancialEntry(selectedOrgId, {
      type: finType,
      category: finCat,
      amountUsd: Number(finAmount) || 0,
      description: finDesc.trim() || 'Recorded transaction',
      referenceNumber: finRef.trim() || `TX-${Date.now().toString().slice(-6)}`,
    });
    setFinancials((prev) => [entry, ...prev]);
    setNewFinModal(false);
    setFinDesc('');
    setFinRef('');
    setFeedback('Financial record posted to local organization ledger.');
  };

  const handleTaskStatus = async (
    taskId: string,
    status: BusinessTask['status'],
    progressPct: number,
  ) => {
    await updateTaskProgress(taskId, status, progressPct);
    setTasks((prev) =>
      prev.map((tItem) =>
        tItem.id === taskId ? { ...tItem, status, progressPct } : tItem,
      ),
    );
    setFeedback(`Task marked as ${status.replace('_', ' ')} (${progressPct}%).`);
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile || !selectedOrgId) return;
    if (!annTitle.trim() || !annContent.trim()) return;
    const created = await createAnnouncement(
      profile,
      selectedOrgId,
      annTitle.trim(),
      annContent.trim(),
      annPinned,
    );
    setAnnouncements((prev) => [created, ...prev]);
    setNewAnnModal(false);
    setAnnTitle('');
    setAnnContent('');
    setAnnPinned(false);
    setFeedback('Company announcement published.');
  };

  const handleCreateSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId || !schName.trim()) return;
    const created = await addWorkSchedule(selectedOrgId, {
      displayName: schName.trim(),
      department: schDept || activeOrg?.departments[0] || 'General',
      dayOfWeek: schDays.trim() || 'Monday – Friday',
      shiftStart: schStart,
      shiftEnd: schEnd,
      notes: schNotes.trim(),
    });
    setSchedules((prev) => [created, ...prev]);
    setNewScheduleModal(false);
    setSchName('');
    setSchNotes('');
    setFeedback(`Shift schedule added for ${created.displayName}.`);
  };

  // Financial calculations
  const totalIncome = financials.filter((f) => f.type === 'income').reduce((sum, f) => sum + f.amountUsd, 0);
  const totalExpense = financials.filter((f) => f.type === 'expense').reduce((sum, f) => sum + f.amountUsd, 0);
  const netRevenue = totalIncome - totalExpense;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      {/* Top Banner with Org Switcher and Back button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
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
              <Building2 className="w-6 h-6 text-[#E5484D]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100">
                DIEUDONNE Business Management Portal
              </h1>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Company data isolation, departments, employee task delegation, schedules, and financial ledger.
            </p>
          </div>
        </div>

        {/* Company Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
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
            onClick={() => setNewOrgModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#111110] dark:bg-white text-white dark:text-[#111110] text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Register Business
          </button>

          <button
            onClick={() => onOpenSection('live')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer shrink-0"
          >
            <Video className="w-4 h-4" />
            Live Meeting
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          {feedback}
        </div>
      )}

      {/* Org Profile Header Card */}
      {activeOrg && (
        <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#E5484D]/10 text-[#E5484D] flex items-center justify-center font-bold text-xl shrink-0">
              {activeOrg.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-[#111110] dark:text-zinc-100">
                  {activeOrg.name}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">
                  VERIFIED ENTERPRISE
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">{activeOrg.description}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 mt-2">
                <span>Category: <strong>{activeOrg.category}</strong></span>
                <span>Director: <strong>{activeOrg.ownerName}</strong></span>
                <span>Departments: <strong>{activeOrg.departments.join(', ')}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onOpenSection('work')}
              className="px-4 py-2 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 border border-[#E6E6E1] dark:border-zinc-800 text-xs font-semibold hover:border-[#E5484D] cursor-pointer"
            >
              Open Employee Workspace
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'overview', label: '📊 Executive Overview' },
            { id: 'tasks', label: `📋 Tasks (${tasks.length})` },
            { id: 'employees', label: `👥 Team & Staff (${members.length})` },
            { id: 'schedules', label: `🕒 Work Schedules (${schedules.length})` },
            { id: 'announcements', label: `📢 Announcements (${announcements.length})` },
            { id: 'financials', label: '💰 Financial Ledger' },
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

      {/* 1. Overview */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Active Staff</span>
              <div className="font-mono-num font-bold text-2xl text-[#111110] dark:text-zinc-100">
                {members.length}
              </div>
              <span className="text-[11px] text-emerald-600 font-semibold">Across {activeOrg?.departments.length || 0} departments</span>
            </div>

            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Tasks Completed</span>
              <div className="font-mono-num font-bold text-2xl text-[#111110] dark:text-zinc-100">
                {tasks.filter((t) => t.status === 'completed').length} / {tasks.length}
              </div>
              <span className="text-[11px] text-zinc-500">Live progress tracking</span>
            </div>

            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Gross Revenue</span>
              <div className="font-mono-num font-bold text-2xl text-emerald-600">
                ${totalIncome.toLocaleString()}
              </div>
              <span className="text-[11px] text-zinc-500">Verified bank/momo settles</span>
            </div>

            <div className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1">
              <span className="text-xs text-zinc-500 font-semibold">Net Balance</span>
              <div className={`font-mono-num font-bold text-2xl ${netRevenue >= 0 ? 'text-[#111110] dark:text-zinc-100' : 'text-red-600'}`}>
                ${netRevenue.toLocaleString()}
              </div>
              <span className="text-[11px] text-zinc-500">${totalExpense.toLocaleString()} operational costs</span>
            </div>
          </div>

          {/* Quick Task delegation + Announcements overview */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#E5484D]" /> Active Department Tasks
                </h3>
                <button
                  onClick={() => setNewTaskModal(true)}
                  className="text-xs font-semibold text-[#E5484D] hover:underline cursor-pointer"
                >
                  + Assign Task
                </button>
              </div>
              {tasks.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">No tasks assigned yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {tasks.slice(0, 4).map((tk) => (
                    <div key={tk.id} className="p-3 bg-[#F4F4F0] dark:bg-zinc-900 rounded-xl space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#111110] dark:text-zinc-100">{tk.title}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          tk.status === 'completed' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'
                        }`}>
                          {tk.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-zinc-500 text-[11px]">
                        <span>Assigned to: {tk.assignedToName} ({tk.department})</span>
                        <span>Due: {tk.deadline}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#E5484D]" /> Company Announcements
                </h3>
                <button
                  onClick={() => setNewAnnModal(true)}
                  className="text-xs font-semibold text-[#E5484D] hover:underline cursor-pointer"
                >
                  + Post Update
                </button>
              </div>
              {announcements.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">No company announcements.</p>
              ) : (
                <div className="space-y-2.5">
                  {announcements.slice(0, 3).map((ann) => (
                    <div key={ann.id} className="p-3 bg-[#F4F4F0] dark:bg-zinc-900 rounded-xl space-y-1 text-xs">
                      <div className="font-bold text-[#111110] dark:text-zinc-100">{ann.title}</div>
                      <p className="text-zinc-600 dark:text-zinc-300 line-clamp-2">{ann.content}</p>
                      <div className="text-[10px] text-zinc-400">By {ann.authorName}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Tasks Management */}
      {tab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              Department Task Delegations ({tasks.length})
            </h2>
            <button
              onClick={() => setNewTaskModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Assign New Task
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tasks.map((task) => (
              <div key={task.id} className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#E5484D]/10 text-[#E5484D]">
                      {task.department}
                    </span>
                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                      task.priority === 'urgent' ? 'bg-red-500/10 text-red-600' : 'bg-zinc-200 dark:bg-zinc-800'
                    }`}>
                      {task.priority}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">
                    {task.title}
                  </h3>
                  <p className="text-xs text-zinc-500 line-clamp-3">{task.description}</p>
                  <div className="text-xs text-zinc-600 dark:text-zinc-400">
                    <div>Assigned to: <strong>{task.assignedToName}</strong></div>
                    <div>Deadline: <strong>{task.deadline}</strong></div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span>Progress: <strong>{task.progressPct}%</strong></span>
                    <span className="capitalize font-semibold">{task.status.replace('_', ' ')}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${task.progressPct}%` }}
                    />
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleTaskStatus(task.id, 'in_progress', 50)}
                      className="flex-1 py-1 text-[11px] font-semibold rounded-lg bg-[#F4F4F0] dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTaskStatus(task.id, 'completed', 100)}
                      className="flex-1 py-1 text-[11px] font-semibold rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      Mark Complete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Team & Employees */}
      {tab === 'employees' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              Company Employees & Role Hierarchy ({members.length})
            </h2>
            <button
              onClick={() => setNewMemberModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Employee / Manager
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {members.map((mem) => (
              <div key={mem.id} className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">{mem.displayName}</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800">
                    {mem.role}
                  </span>
                </div>
                <div className="text-xs text-zinc-500">{mem.title} · {mem.department}</div>
                <div className="text-xs text-zinc-400">{mem.email}</div>
                <div className="pt-2 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between text-xs">
                  <span>Comp: <strong>${mem.salaryMonthlyUsd?.toLocaleString()}/mo</strong></span>
                  <span className="text-emerald-600 font-semibold">Active Staff</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Schedules */}
      {tab === 'schedules' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              Work Schedules & Shift Hours
            </h2>
            <button
              type="button"
              onClick={() => setNewScheduleModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Shift Schedule
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schedules.map((sch) => (
              <div key={sch.id} className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#111110] dark:text-zinc-100">{sch.displayName}</span>
                  <span className="font-semibold text-zinc-500">{sch.department}</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <Calendar className="w-4 h-4 text-[#E5484D]" />
                  <span>{sch.dayOfWeek}</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <Clock className="w-4 h-4 text-[#E5484D]" />
                  <span>{sch.shiftStart} – {sch.shiftEnd}</span>
                </div>
                {sch.notes && <p className="text-zinc-500 pt-1">{sch.notes}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4b. Announcements */}
      {tab === 'announcements' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
              Company Announcements ({announcements.length})
            </h2>
            <button
              type="button"
              onClick={() => setNewAnnModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Post Update
            </button>
          </div>
          {announcements.length === 0 ? (
            <div className="p-8 text-center bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl text-xs text-zinc-500">
              No announcements posted yet.
            </div>
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <div key={ann.id} className="p-4 bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100">{ann.title}</h3>
                    {ann.pinned && (
                      <span className="px-2 py-0.5 rounded bg-[#E5484D]/10 text-[#E5484D] text-[10px] font-bold uppercase">
                        Pinned
                      </span>
                    )}
                  </div>
                  <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">{ann.content}</p>
                  <div className="text-[11px] text-zinc-400">Posted by {ann.authorName}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Financial Ledger */}
      {tab === 'financials' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
                Business Financial Center & Ledger
              </h2>
              <p className="text-xs text-zinc-500">Real-time revenue, verified settlements, and operational expenses.</p>
            </div>
            <button
              onClick={() => setNewFinModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Record Entry
            </button>
          </div>

          <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden divide-y divide-[#E6E6E1] dark:divide-zinc-800">
            {financials.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No financial transactions recorded yet. Click Record Entry to log real income or expenses.
              </div>
            ) : (
              financials.map((fin) => (
                <div key={fin.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#111110] dark:text-zinc-100">{fin.category}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        fin.type === 'income' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-red-500/10 text-red-600'
                      }`}>
                        {fin.type}
                      </span>
                    </div>
                    <p className="text-zinc-500 mt-0.5">{fin.description}</p>
                    <div className="text-[10px] text-zinc-400 mt-1">Ref: {fin.referenceNumber} · {fin.date}</div>
                  </div>

                  <div className="text-end font-mono-num font-bold text-base">
                    <span className={fin.type === 'income' ? 'text-emerald-600' : 'text-red-600'}>
                      {fin.type === 'income' ? '+' : '-'}${fin.amountUsd.toLocaleString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal: Register Business */}
      {newOrgModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Register Business Organization</h3>
            <form onSubmit={handleCreateOrg} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Company / Organization Name</label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g. Apex Digital Media Ltd"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Industry Category</label>
                  <select
                    value={orgCategory}
                    onChange={(e) => setOrgCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    <option value="Tech & Software">Tech & Software</option>
                    <option value="Entertainment & Media">Entertainment & Media</option>
                    <option value="Retail & Marketplace">Retail & Marketplace</option>
                    <option value="Logistics & Delivery">Logistics & Delivery</option>
                    <option value="Financial Services">Financial Services</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Departments (Comma separated)</label>
                  <input
                    type="text"
                    value={orgDepts}
                    onChange={(e) => setOrgDepts(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Description & Mission</label>
                <textarea
                  rows={2}
                  value={orgDesc}
                  onChange={(e) => setOrgDesc(e.target.value)}
                  placeholder="Summary of business operations..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewOrgModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Register Business
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Assign Task */}
      {newTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Assign Department Task</h3>
            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Task Title</label>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="e.g. Produce 4K Streaming Teaser for Festival"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Assignee Name</label>
                  <input
                    type="text"
                    required
                    value={taskAssignee}
                    onChange={(e) => setTaskAssignee(e.target.value)}
                    placeholder="e.g. Jean-Pierre"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Deadline Date</label>
                  <input
                    type="date"
                    required
                    value={taskDeadline}
                    onChange={(e) => setTaskDeadline(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Department</label>
                  <select
                    value={taskDept}
                    onChange={(e) => setTaskDept(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    {activeOrg?.departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Detailed Instructions</label>
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Task scope and deliverables..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewTaskModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Assign Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Member */}
      {newMemberModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Add Staff / Employee Member</h3>
            <form onSubmit={handleAddMember} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={memName}
                    onChange={(e) => setMemName(e.target.value)}
                    placeholder="e.g. Diane Mugisha"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={memEmail}
                    onChange={(e) => setMemEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Role Permission</label>
                  <select
                    value={memRole}
                    onChange={(e) => setMemRole(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="boss">Boss / Executive</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Job Title</label>
                  <input
                    type="text"
                    value={memTitle}
                    onChange={(e) => setMemTitle(e.target.value)}
                    placeholder="e.g. Senior Broadcast Engineer"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewMemberModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Add Member
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Financial Entry */}
      {newFinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Record Verified Financial Entry</h3>
            <form onSubmit={handleAddFinancial} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Type</label>
                  <select
                    value={finType}
                    onChange={(e) => setFinType(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    <option value="income">Income / Revenue (+)</option>
                    <option value="expense">Expense / Operating (-)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Amount (USD)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={finAmount}
                    onChange={(e) => setFinAmount(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Category & Reference</label>
                <input
                  type="text"
                  required
                  value={finCat}
                  onChange={(e) => setFinCat(e.target.value)}
                  placeholder="e.g. Live Video Ad Revenue"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewFinModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Record Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Post Announcement */}
      {newAnnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Publish Company Announcement</h3>
            <form onSubmit={handleCreateAnnouncement} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Announcement Title</label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="e.g. Q1 Production Schedule Update"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Message</label>
                <textarea
                  rows={3}
                  required
                  value={annContent}
                  onChange={(e) => setAnnContent(e.target.value)}
                  placeholder="Share updates across departments..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={annPinned}
                  onChange={(e) => setAnnPinned(e.target.checked)}
                  className="accent-[#E5484D]"
                />
                <span>Pin announcement to top</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewAnnModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Publish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Work Schedule */}
      {newScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Add Work Schedule</h3>
            <form onSubmit={handleCreateSchedule} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Team or Employee Name</label>
                <input
                  type="text"
                  required
                  value={schName}
                  onChange={(e) => setSchName(e.target.value)}
                  placeholder="e.g. Broadcast Desk"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Department</label>
                  <select
                    value={schDept || activeOrg?.departments[0] || 'General'}
                    onChange={(e) => setSchDept(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none font-semibold"
                  >
                    {(activeOrg?.departments || ['General']).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Days</label>
                  <input
                    type="text"
                    required
                    value={schDays}
                    onChange={(e) => setSchDays(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Shift Start</label>
                  <input
                    type="time"
                    required
                    value={schStart}
                    onChange={(e) => setSchStart(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold block mb-1">Shift End</label>
                  <input
                    type="time"
                    required
                    value={schEnd}
                    onChange={(e) => setSchEnd(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold block mb-1">Shift Notes</label>
                <input
                  type="text"
                  value={schNotes}
                  onChange={(e) => setSchNotes(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewScheduleModal(false)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

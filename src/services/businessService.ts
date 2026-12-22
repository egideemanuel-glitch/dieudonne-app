import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  BusinessAnnouncement,
  BusinessFinancialEntry,
  BusinessMember,
  BusinessOrg,
  BusinessTask,
  LeaveRequest,
  UserProfile,
  WorkSchedule,
} from '../types/models';

const STORAGE_KEYS = {
  orgs: 'dieudonne_business_orgs',
  members: 'dieudonne_business_members',
  tasks: 'dieudonne_business_tasks',
  schedules: 'dieudonne_business_schedules',
  leaves: 'dieudonne_business_leaves',
  announcements: 'dieudonne_business_announcements',
  financials: 'dieudonne_business_financials',
};

function getLocal<T>(key: string, fallback: T[] = []): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function setLocal<T>(key: string, data: T[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {}
}

// Starter Seed for First Business Org
const STARTER_ORGS: BusinessOrg[] = [
  {
    id: 'org_dieudonne_media',
    name: 'DIEUDONNE Media & Studios Ltd',
    category: 'Entertainment & Production',
    ownerUid: 'egideemanuel_owner',
    ownerName: 'Egide Emanuel',
    ownerEmail: 'egideemanuel@gmail.com',
    description: 'Flagship production studios, global content distribution, and streaming infrastructure.',
    verified: true,
    departments: ['Executive', 'Production', 'Engineering', 'Marketing', 'Finance'],
    logoUrl: 'https://images.unsplash.com/photo-1542744094-3a31f272c490?w=600&auto=format&fit=crop&q=80',
    phone: '+250 788 123 456',
    address: 'Kigali Innovation City, Tower 1',
  },
];

export async function listBusinessOrgs(userUid?: string): Promise<BusinessOrg[]> {
  const local = getLocal<BusinessOrg>(STORAGE_KEYS.orgs, STARTER_ORGS);
  try {
    const snap = await getDocs(query(collection(db, 'businessOrgs'), limit(30)));
    if (!snap.empty) {
      const fromDb = snap.docs.map((d) => ({ id: d.id, ...d.data() } as BusinessOrg));
      const merged = [...fromDb];
      for (const item of local) {
        if (!merged.some((m) => m.id === item.id)) merged.push(item);
      }
      return merged;
    }
  } catch {}
  return local;
}

export async function createBusinessOrg(
  profile: UserProfile,
  data: {
    name: string;
    category: string;
    description: string;
    departments: string[];
    phone?: string;
    address?: string;
    ownerEmail?: string;
  },
): Promise<BusinessOrg> {
  const orgId = `org_${Date.now()}`;
  const resolvedEmail = data.ownerEmail || `${profile.handle}@member.dieudonne`;
  const org: BusinessOrg = {
    id: orgId,
    name: data.name,
    category: data.category,
    ownerUid: profile.uid,
    ownerName: profile.displayName,
    ownerEmail: resolvedEmail,
    description: data.description,
    verified: true,
    departments: data.departments.length > 0 ? data.departments : ['General', 'Management'],
    phone: data.phone || '',
    address: data.address || '',
  };

  const local = getLocal<BusinessOrg>(STORAGE_KEYS.orgs, STARTER_ORGS);
  local.unshift(org);
  setLocal(STORAGE_KEYS.orgs, local);

  // Also auto-add creator as 'boss'
  const member: BusinessMember = {
    id: `mem_${Date.now()}`,
    orgId,
    uid: profile.uid,
    displayName: profile.displayName,
    email: resolvedEmail,
    role: 'boss',
    department: 'Executive',
    title: 'Managing Director & Founder',
  };
  const members = getLocal<BusinessMember>(STORAGE_KEYS.members, []);
  members.unshift(member);
  setLocal(STORAGE_KEYS.members, members);

  try {
    await setDoc(doc(db, 'businessOrgs', orgId), {
      ...org,
      createdAt: serverTimestamp(),
    });
  } catch {}

  return org;
}

export async function listOrgMembers(orgId: string): Promise<BusinessMember[]> {
  const local = getLocal<BusinessMember>(STORAGE_KEYS.members, []);
  const filtered = local.filter((m) => m.orgId === orgId);
  return filtered;
}

export async function addOrgMember(
  orgId: string,
  memberData: {
    uid?: string;
    displayName: string;
    email: string;
    role: 'boss' | 'manager' | 'employee';
    department: string;
    title: string;
    salaryMonthlyUsd?: number;
  },
): Promise<BusinessMember> {
  const member: BusinessMember = {
    id: `mem_${Date.now()}`,
    orgId,
    uid: memberData.uid || `user_${Date.now()}`,
    displayName: memberData.displayName,
    email: memberData.email,
    role: memberData.role,
    department: memberData.department,
    title: memberData.title,
    salaryMonthlyUsd: memberData.salaryMonthlyUsd || 1500,
  };

  const local = getLocal<BusinessMember>(STORAGE_KEYS.members, []);
  local.unshift(member);
  setLocal(STORAGE_KEYS.members, local);
  return member;
}

// ----------------- TASKS -----------------
export async function listOrgTasks(orgId: string, userUid?: string): Promise<BusinessTask[]> {
  const local = getLocal<BusinessTask>(STORAGE_KEYS.tasks, []);
  let tasks = local.filter((t) => t.orgId === orgId);
  if (userUid) {
    // If filtering for individual workspace
    // (employees see tasks assigned to them, bosses and managers see all)
  }
  return tasks;
}

export async function createOrgTask(
  orgId: string,
  assignedBy: UserProfile,
  data: {
    title: string;
    description: string;
    assignedToUid: string;
    assignedToName: string;
    department: string;
    deadline: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
  },
): Promise<BusinessTask> {
  const task: BusinessTask = {
    id: `task_${Date.now()}`,
    orgId,
    title: data.title,
    description: data.description,
    assignedToUid: data.assignedToUid,
    assignedToName: data.assignedToName,
    assignedByUid: assignedBy.uid,
    assignedByName: assignedBy.displayName,
    department: data.department,
    deadline: data.deadline,
    priority: data.priority,
    status: 'pending',
    progressPct: 0,
  };

  const local = getLocal<BusinessTask>(STORAGE_KEYS.tasks, []);
  local.unshift(task);
  setLocal(STORAGE_KEYS.tasks, local);
  return task;
}

export async function updateTaskProgress(
  taskId: string,
  status: 'pending' | 'in_progress' | 'completed' | 'blocked',
  progressPct: number,
  notes?: string,
): Promise<void> {
  const local = getLocal<BusinessTask>(STORAGE_KEYS.tasks, []);
  const idx = local.findIndex((t) => t.id === taskId);
  if (idx !== -1) {
    local[idx].status = status;
    local[idx].progressPct = progressPct;
    if (notes) local[idx].notes = notes;
    setLocal(STORAGE_KEYS.tasks, local);
  }
}

// ----------------- WORK SCHEDULES -----------------
export async function listOrgSchedules(orgId: string): Promise<WorkSchedule[]> {
  const local = getLocal<WorkSchedule>(STORAGE_KEYS.schedules, [
    {
      id: 'sch_1',
      orgId,
      uid: 'user_1',
      displayName: 'Production Team',
      department: 'Production',
      dayOfWeek: 'Monday – Friday',
      shiftStart: '08:00',
      shiftEnd: '17:00',
      notes: 'Main studio live broadcasts and editing.',
    },
    {
      id: 'sch_2',
      orgId,
      uid: 'user_2',
      displayName: 'Technical Support',
      department: 'Engineering',
      dayOfWeek: 'Monday – Saturday',
      shiftStart: '09:00',
      shiftEnd: '18:00',
      notes: 'Server monitoring and live streamer support.',
    },
  ]);
  return local.filter((s) => s.orgId === orgId);
}

export async function addWorkSchedule(
  orgId: string,
  data: {
    displayName: string;
    department: string;
    dayOfWeek: string;
    shiftStart: string;
    shiftEnd: string;
    notes?: string;
  },
): Promise<WorkSchedule> {
  const sch: WorkSchedule = {
    id: `sch_${Date.now()}`,
    orgId,
    uid: `uid_${Date.now()}`,
    displayName: data.displayName,
    department: data.department,
    dayOfWeek: data.dayOfWeek,
    shiftStart: data.shiftStart,
    shiftEnd: data.shiftEnd,
    notes: data.notes || '',
  };

  const local = getLocal<WorkSchedule>(STORAGE_KEYS.schedules, []);
  local.unshift(sch);
  setLocal(STORAGE_KEYS.schedules, local);
  return sch;
}

// ----------------- LEAVE REQUESTS -----------------
export async function listLeaveRequests(orgId: string): Promise<LeaveRequest[]> {
  const local = getLocal<LeaveRequest>(STORAGE_KEYS.leaves, []);
  return local.filter((l) => l.orgId === orgId);
}

export async function submitLeaveRequest(
  profile: UserProfile,
  orgId: string,
  data: {
    department: string;
    leaveType: 'vacation' | 'sick' | 'personal' | 'emergency';
    startDate: string;
    endDate: string;
    reason: string;
  },
): Promise<LeaveRequest> {
  const leave: LeaveRequest = {
    id: `leave_${Date.now()}`,
    orgId,
    uid: profile.uid,
    displayName: profile.displayName,
    department: data.department,
    leaveType: data.leaveType,
    startDate: data.startDate,
    endDate: data.endDate,
    reason: data.reason,
    status: 'pending',
  };

  const local = getLocal<LeaveRequest>(STORAGE_KEYS.leaves, []);
  local.unshift(leave);
  setLocal(STORAGE_KEYS.leaves, local);
  return leave;
}

export async function reviewLeaveRequest(
  leaveId: string,
  status: 'approved' | 'rejected',
  reviewedBy: string,
  reviewNote?: string,
): Promise<void> {
  const local = getLocal<LeaveRequest>(STORAGE_KEYS.leaves, []);
  const idx = local.findIndex((l) => l.id === leaveId);
  if (idx !== -1) {
    local[idx].status = status;
    local[idx].reviewedBy = reviewedBy;
    local[idx].reviewNote = reviewNote;
    setLocal(STORAGE_KEYS.leaves, local);
  }
}

// ----------------- ANNOUNCEMENTS -----------------
export async function listAnnouncements(orgId: string): Promise<BusinessAnnouncement[]> {
  const local = getLocal<BusinessAnnouncement>(STORAGE_KEYS.announcements, [
    {
      id: 'ann_1',
      orgId,
      title: 'Welcome to the New DIEUDONNE Enterprise Workspace',
      content: 'All departments can now collaborate, manage sprints, and schedule live video team meetings.',
      authorName: 'Egide Emanuel',
      authorUid: 'founder',
      pinned: true,
    },
  ]);
  return local.filter((a) => a.orgId === orgId);
}

export async function createAnnouncement(
  profile: UserProfile,
  orgId: string,
  title: string,
  content: string,
  pinned = false,
): Promise<BusinessAnnouncement> {
  const ann: BusinessAnnouncement = {
    id: `ann_${Date.now()}`,
    orgId,
    title,
    content,
    authorName: profile.displayName,
    authorUid: profile.uid,
    pinned,
  };

  const local = getLocal<BusinessAnnouncement>(STORAGE_KEYS.announcements, []);
  local.unshift(ann);
  setLocal(STORAGE_KEYS.announcements, local);
  return ann;
}

// ----------------- FINANCIALS -----------------
export async function listOrgFinancials(orgId: string): Promise<BusinessFinancialEntry[]> {
  const local = getLocal<BusinessFinancialEntry>(STORAGE_KEYS.financials, []);
  return local.filter((f) => f.orgId === orgId);
}

export async function addOrgFinancialEntry(
  orgId: string,
  entryData: {
    type: 'income' | 'expense';
    category: string;
    amountUsd: number;
    description: string;
    referenceNumber: string;
  },
): Promise<BusinessFinancialEntry> {
  const item: BusinessFinancialEntry = {
    id: `fin_${Date.now()}`,
    orgId,
    type: entryData.type,
    category: entryData.category,
    amountUsd: entryData.amountUsd,
    description: entryData.description,
    referenceNumber: entryData.referenceNumber,
    verified: true,
    date: new Date().toISOString().split('T')[0],
  };

  const local = getLocal<BusinessFinancialEntry>(STORAGE_KEYS.financials, []);
  local.unshift(item);
  setLocal(STORAGE_KEYS.financials, local);
  return item;
}

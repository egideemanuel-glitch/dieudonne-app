import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  FileCheck,
  GraduationCap,
  PlayCircle,
  Plus,
  Search,
  Send,
  Star,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import type {
  AppSection,
  CourseItem,
  JobApplicationItem,
  JobListingItem,
  ProfessionalServiceItem,
  ServiceBookingItem,
} from '../../types/models';

interface LearningSectionProps {
  onBack?: () => void;
  onOpenSection?: (section: AppSection, focusId?: string) => void;
}

const STARTER_COURSES: CourseItem[] = [
  {
    id: 'course_1',
    title: 'Mastering Cinematic Video Production & Color Grading',
    instructorName: 'Egide Emanuel',
    instructorTitle: 'Executive Director & Cinematographer',
    category: 'Filmmaking & Media',
    level: 'Intermediate',
    thumbnailUrl: 'https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=600&auto=format&fit=crop&q=80',
    durationHours: 6.5,
    lessonsCount: 8,
    rating: 4.9,
    enrolledCount: 1420,
    description: 'Learn modern 4K framing, 3-point lighting setup, DaVinci Resolve color pipelines, and high-bitrate encoding for DIEUDONNE.',
    lessons: [
      { id: 'l1', title: 'Camera Sensors, Focal Lengths and Composition', durationMinutes: 28, summary: 'Rule of thirds, anamorphic aspect ratios and lens choice.' },
      { id: 'l2', title: 'Lighting Masterclass: Key, Fill and Hair Light', durationMinutes: 34, summary: 'Controlling shadows and soft diffusers on a budget.' },
      { id: 'l3', title: 'Color Science & LUT Workflows', durationMinutes: 45, summary: 'Node-based grading and skin tone vector scopes.' },
    ],
    quiz: [
      {
        id: 'q1',
        question: 'Which camera setting controls motion blur in cinematic 24fps filming?',
        options: ['1/48 shutter speed (180 degree rule)', 'ISO 6400', 'Auto exposure lock', 'Digital zoom'],
        correctOptionIndex: 0,
      },
      {
        id: 'q2',
        question: 'What is the standard color space for web and mobile streaming?',
        options: ['Rec.709 / sRGB', 'Adobe RGB 1998', 'Monochrome Raw', 'CMYK'],
        correctOptionIndex: 0,
      },
    ],
  },
  {
    id: 'course_2',
    title: 'Full-Stack Web & Mobile App Development with AI Studio',
    instructorName: 'Diane Mugisha',
    instructorTitle: 'Principal Software Architect',
    category: 'Tech & Code',
    level: 'Beginner',
    thumbnailUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=600&auto=format&fit=crop&q=80',
    durationHours: 8.0,
    lessonsCount: 10,
    rating: 4.8,
    enrolledCount: 2310,
    description: 'Build real-time React, TypeScript, Tailwind CSS and Cloud Firestore cloud architectures with hardened rules.',
    lessons: [
      { id: 'l1', title: 'TypeScript Interfaces & Safe Models', durationMinutes: 30, summary: 'Type unions, strict compiler flags, and model encapsulation.' },
      { id: 'l2', title: 'Firebase Firestore Rules & RBAC', durationMinutes: 42, summary: 'Writing airtight security rules that block unauthorized data access.' },
    ],
  },
  {
    id: 'course_3',
    title: 'Digital Marketing & Content Creator Monetization Strategy',
    instructorName: 'Claude Ndayizeye',
    instructorTitle: 'Growth & Monetization Lead',
    category: 'Marketing',
    level: 'Beginner',
    thumbnailUrl: 'https://images.unsplash.com/photo-1557804506-669a67965ba0?w=600&auto=format&fit=crop&q=80',
    durationHours: 4.2,
    lessonsCount: 6,
    rating: 4.7,
    enrolledCount: 980,
    description: 'How to scale your audience to meet the DIEUDONNE 1,000 views/subscribers threshold and build brand sponsorships.',
    lessons: [
      { id: 'l1', title: 'Algorithm Optimization: Click-Through & Retention', durationMinutes: 25, summary: 'Crafting irresistible thumbnails and first-5-second hooks.' },
    ],
  },
];

const STARTER_JOBS: JobListingItem[] = [
  {
    id: 'job_1',
    title: 'Senior Broadcast & Streaming Infrastructure Engineer',
    companyName: 'DIEUDONNE Media & Studios',
    location: 'Kigali Innovation City / Remote',
    employmentType: 'Full-time',
    salaryRangeUsd: '$3,500 – $5,000 / month',
    category: 'Software Engineering',
    description: 'We are expanding our global low-latency WebRTC and HLS streaming cluster to support multi-million concurrent viewers.',
    requirements: ['3+ years with Node.js & TypeScript', 'Experience with WebRTC/video codecs', 'Cloud Firestore & GCP'],
    postedDate: '2 days ago',
    applicationsCount: 18,
  },
  {
    id: 'job_2',
    title: 'Shorts & Social Video Editor (Creator Studio Partner)',
    companyName: 'Apex Digital Content',
    location: 'Remote',
    employmentType: 'Contract',
    salaryRangeUsd: '$1,800 – $2,500 / month',
    category: 'Content Creation',
    description: 'Produce high-tempo, captions-animated vertical short videos for trending creator accounts.',
    requirements: ['Premiere Pro / After Effects or CapCut Pro', 'Fast 24-hour turnaround', 'Strong pacing sense'],
    postedDate: 'Just now',
    applicationsCount: 42,
  },
  {
    id: 'job_3',
    title: 'Logistics Fleet Dispatch Coordinator (Internship)',
    companyName: 'DIEUDONNE Express Delivery',
    location: 'Kigali, Rwanda',
    employmentType: 'Internship',
    salaryRangeUsd: '$800 – $1,200 / month',
    category: 'Logistics',
    description: 'Support real-time courier route assignment, customer PIN verification, and fulfillment tracking.',
    requirements: ['Good communication skills', 'Detail-oriented', 'Familiar with mobile dispatch tools'],
    postedDate: '3 days ago',
    applicationsCount: 9,
  },
];

const STARTER_SERVICES: ProfessionalServiceItem[] = [
  {
    id: 'serv_1',
    providerUid: 'prov_1',
    providerName: 'Patrick M. (Pro Editor)',
    title: 'Professional 4K Video Editing & Sound Design',
    serviceCategory: 'Video Editing',
    rateUsdPerHour: 35,
    rating: 4.9,
    reviewsCount: 29,
    deliveryDays: 2,
    description: 'Complete YouTube long-form and Shorts editing, sound cleanup, color grading and dynamic animated subtitles.',
    availability: 'available',
  },
  {
    id: 'serv_2',
    providerUid: 'prov_2',
    providerName: 'SoundWave Studio',
    title: 'Vocal Tuning, Mixing & Audio Mastering',
    serviceCategory: 'Audio Mastering',
    rateUsdPerHour: 45,
    rating: 5.0,
    reviewsCount: 18,
    deliveryDays: 1,
    description: 'Pro vocal pitch correction, multi-track stems mixing, mastering to streaming loudness standards (-14 LUFS).',
    availability: 'available',
  },
  {
    id: 'serv_3',
    providerUid: 'prov_3',
    providerName: 'Studio Pixel Kigali',
    title: 'Custom Brand Identity & YouTube Thumbnail Design',
    serviceCategory: 'Graphic Design',
    rateUsdPerHour: 25,
    rating: 4.8,
    reviewsCount: 34,
    deliveryDays: 1,
    description: 'High-CTR thumbnail graphics, channel banners, vector logo creation, and social media post kits.',
    availability: 'available',
  },
];

export function LearningSection({ onBack, onOpenSection }: LearningSectionProps) {
  const { user, profile, requireAuth } = useAuth();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'courses' | 'jobs' | 'services'>('courses');
  const [courses] = useState<CourseItem[]>(STARTER_COURSES);
  const [jobs] = useState<JobListingItem[]>(STARTER_JOBS);
  const [services] = useState<ProfessionalServiceItem[]>(STARTER_SERVICES);

  // Active course viewing modal
  const [viewingCourse, setViewingCourse] = useState<CourseItem | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [completedLessons, setCompletedLessons] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem('dieudonne_learning_progress_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<{ scorePct: number; correct: number; total: number; passed: boolean } | null>(null);

  // Job application modal
  const [applyingJob, setApplyingJob] = useState<JobListingItem | null>(null);
  const [resumeSummary, setResumeSummary] = useState('');
  const [portfolioLink, setPortfolioLink] = useState('');
  const [myApplications, setMyApplications] = useState<JobApplicationItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('dieudonne_job_applications_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Booking service modal
  const [bookingService, setBookingService] = useState<ProfessionalServiceItem | null>(null);
  const [appointmentDate, setAppointmentDate] = useState('2026-12-28');
  const [bookingNotes, setBookingNotes] = useState('');
  const [myBookings, setMyBookings] = useState<ServiceBookingItem[]>(() => {
    try {
      const raw = window.localStorage.getItem('dieudonne_service_bookings_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem('dieudonne_learning_progress_v1', JSON.stringify(completedLessons));
    } catch {}
  }, [completedLessons]);

  useEffect(() => {
    try {
      window.localStorage.setItem('dieudonne_job_applications_v1', JSON.stringify(myApplications));
    } catch {}
  }, [myApplications]);

  useEffect(() => {
    try {
      window.localStorage.setItem('dieudonne_service_bookings_v1', JSON.stringify(myBookings));
    } catch {}
  }, [myBookings]);

  const handleApplyJob = (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile || !applyingJob) return;
    const app: JobApplicationItem = {
      id: `app_${Date.now()}`,
      jobId: applyingJob.id,
      jobTitle: applyingJob.title,
      applicantUid: profile.uid,
      applicantName: profile.displayName,
      applicantEmail: user?.email || `${profile.handle}@member.dieudonne`,
      resumeSummary: resumeSummary.trim(),
      portfolioUrl: portfolioLink.trim(),
      status: 'submitted',
    };
    setMyApplications((prev) => [app, ...prev]);
    setApplyingJob(null);
    setResumeSummary('');
    setPortfolioLink('');
    setFeedback(`Application submitted for ${app.jobTitle}. Saved locally for review.`);
  };

  const handleBookService = (e: FormEvent) => {
    e.preventDefault();
    if (!requireAuth() || !profile || !bookingService) return;
    const b: ServiceBookingItem = {
      id: `bk_${Date.now()}`,
      serviceId: bookingService.id,
      serviceTitle: bookingService.title,
      clientUid: profile.uid,
      clientName: profile.displayName,
      providerName: bookingService.providerName,
      appointmentDate,
      notes: bookingNotes.trim(),
      status: 'requested',
      priceUsd: bookingService.rateUsdPerHour,
    };
    setMyBookings((prev) => [b, ...prev]);
    setBookingService(null);
    setBookingNotes('');
    setFeedback(`Appointment requested with ${b.providerName}.`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-6 animate-fade-in">
      {/* Top Banner with Back button */}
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
              <GraduationCap className="w-6 h-6 text-[#E5484D]" />
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#111110] dark:text-zinc-100">
                DIEUDONNE Learning, Jobs & Services
              </h1>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Online courses, creator masterclasses, career opportunities, and freelance professional bookings.
            </p>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex p-1 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('courses')}
            className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'courses'
                ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500'
            }`}
          >
            🎓 Courses
          </button>
          <button
            onClick={() => setActiveTab('jobs')}
            className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'jobs'
                ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500'
            }`}
          >
            💼 Jobs & Internships
          </button>
          <button
            onClick={() => setActiveTab('services')}
            className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'services'
                ? 'bg-white dark:bg-zinc-800 text-[#111110] dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500'
            }`}
          >
            🛠️ Pro Services
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">
          {feedback}
        </div>
      )}

      {/* ---------------- 1. COURSES TAB ---------------- */}
      {activeTab === 'courses' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#E5484D]" /> Verified Creator & Tech Masterclasses (3 per row)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((course) => (
              <div
                key={course.id}
                className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden flex flex-col justify-between p-4 space-y-3 group"
              >
                <div className="space-y-3">
                  <div
                    onClick={() => {
                      setViewingCourse(course);
                      setActiveLessonId(course.lessons[0]?.id || '');
                    }}
                    className="relative aspect-video rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 cursor-pointer"
                  >
                    <img
                      src={course.thumbnailUrl}
                      alt={course.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono-num flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#E5484D]" /> {course.durationHours} hrs
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#E5484D]">{course.category}</span>
                    <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-semibold text-[10px]">
                      {course.level}
                    </span>
                  </div>

                  <h3
                    onClick={() => {
                      setViewingCourse(course);
                      setActiveLessonId(course.lessons[0]?.id || '');
                    }}
                    className="font-display text-sm font-bold text-[#111110] dark:text-zinc-100 line-clamp-2 hover:text-[#E5484D] transition-colors cursor-pointer"
                  >
                    {course.title}
                  </h3>

                  <p className="text-xs text-zinc-500 line-clamp-2">{course.description}</p>

                  <div className="flex items-center justify-between text-xs text-zinc-500 pt-1">
                    <span>Instructor: <strong>{course.instructorName}</strong></span>
                    <span className="flex items-center gap-1 font-mono-num font-bold text-amber-500">
                      <Star className="w-3.5 h-3.5 fill-current" /> {course.rating} ({course.enrolledCount})
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500">{course.lessons.length} Modules</span>
                  <button
                    onClick={() => {
                      setViewingCourse(course);
                      setActiveLessonId(course.lessons[0]?.id || '');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
                  >
                    Start Course & Quizzes
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- 2. JOBS TAB ---------------- */}
      {activeTab === 'jobs' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[#E5484D]" /> Careers, Tech & Creator Studio Opportunities
              </h2>
              <p className="text-xs text-zinc-500">Verified vacancies from DIEUDONNE enterprises and network partners.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800">
                      {job.employmentType}
                    </span>
                    <span className="text-xs font-mono-num text-zinc-400">{job.postedDate}</span>
                  </div>

                  <h3 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
                    {job.title}
                  </h3>
                  <div className="text-xs font-semibold text-emerald-600">{job.salaryRangeUsd}</div>
                  <div className="text-xs text-zinc-500">{job.companyName} · {job.location}</div>
                  <p className="text-xs text-zinc-500 line-clamp-3 leading-relaxed">{job.description}</p>
                </div>

                <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-[11px] text-zinc-400 font-mono-num">{job.applicationsCount} applied</span>
                  <button
                    onClick={() => setApplyingJob(job)}
                    className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
                  >
                    Apply Now
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Submitted Applications History */}
          {myApplications.length > 0 && (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold">My Submitted Applications ({myApplications.length})</h3>
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {myApplications.map((app) => (
                  <div key={app.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-sm text-[#111110] dark:text-zinc-100">{app.jobTitle}</div>
                      <div className="text-zinc-500 mt-0.5">{app.resumeSummary}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-amber-500/10 text-amber-600 font-bold uppercase text-[10px]">
                      {app.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- 3. SERVICES TAB ---------------- */}
      {activeTab === 'services' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100 flex items-center gap-2">
                <Wrench className="w-5 h-5 text-[#E5484D]" /> Book Verified Creative & Technical Freelancers
              </h2>
              <p className="text-xs text-zinc-500">Hire vetted editors, audio engineers, designers, and software specialists.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((serv) => (
              <div
                key={serv.id}
                className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#E5484D]/10 text-[#E5484D]">
                      {serv.serviceCategory}
                    </span>
                    <span className="flex items-center gap-1 text-amber-500 font-bold text-xs">
                      <Star className="w-3.5 h-3.5 fill-current" /> {serv.rating}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-bold text-[#111110] dark:text-zinc-100">
                    {serv.title}
                  </h3>
                  <div className="text-xs text-zinc-500">{serv.providerName}</div>
                  <p className="text-xs text-zinc-500 line-clamp-3 leading-relaxed">{serv.description}</p>
                </div>

                <div className="pt-3 border-t border-[#E6E6E1] dark:border-zinc-800 flex items-center justify-between">
                  <div className="font-mono-num font-bold text-sm text-[#111110] dark:text-zinc-100">
                    ${serv.rateUsdPerHour} / hr
                  </div>
                  <button
                    onClick={() => setBookingService(serv)}
                    className="px-4 py-2 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
                  >
                    Request Booking
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Bookings History */}
          {myBookings.length > 0 && (
            <div className="bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold">My Service Bookings ({myBookings.length})</h3>
              <div className="divide-y divide-[#E6E6E1] dark:divide-zinc-800">
                {myBookings.map((bk) => (
                  <div key={bk.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-sm text-[#111110] dark:text-zinc-100">{bk.serviceTitle}</div>
                      <div className="text-zinc-500">Provider: {bk.providerName} · Date: {bk.appointmentDate}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-600 font-bold uppercase text-[10px]">
                      {bk.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Course Player & Quiz Modal */}
      {viewingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-[#E6E6E1] dark:border-zinc-800">
              <h3 className="font-display text-base font-bold truncate">{viewingCourse.title}</h3>
              <button onClick={() => setViewingCourse(null)} className="text-zinc-400 hover:text-zinc-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {(() => {
                const currentLesson =
                  viewingCourse.lessons.find((l) => l.id === activeLessonId) ||
                  viewingCourse.lessons[0];
                const lessonKey = currentLesson ? `${viewingCourse.id}:${currentLesson.id}` : '';
                const isLessonDone = Boolean(lessonKey && completedLessons[lessonKey]);
                const doneCount = viewingCourse.lessons.filter(
                  (l) => completedLessons[`${viewingCourse.id}:${l.id}`],
                ).length;

                return (
                  <div className="rounded-xl bg-[#111114] text-white overflow-hidden border border-zinc-800">
                    <div className="relative h-44 bg-black">
                      <img
                        src={viewingCourse.thumbnailUrl}
                        alt={viewingCourse.title}
                        className="w-full h-full object-cover opacity-50"
                      />
                      <div className="absolute inset-0 p-4 flex flex-col justify-between bg-gradient-to-t from-black/90 via-black/40 to-transparent">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-[#E5484D] font-bold">
                            {currentLesson ? `Lesson: ${currentLesson.durationMinutes} min` : viewingCourse.category}
                          </span>
                          <span className="font-mono-num text-zinc-300">
                            {doneCount}/{viewingCourse.lessons.length} completed
                          </span>
                        </div>
                        {currentLesson && (
                          <div className="space-y-1">
                            <h4 className="font-display text-base font-bold">{currentLesson.title}</h4>
                            <p className="text-xs text-zinc-300">{currentLesson.summary}</p>
                          </div>
                        )}
                      </div>
                    </div>
                    {currentLesson && (
                      <div className="p-3 bg-zinc-900 flex items-center justify-between gap-2 text-xs">
                        <span className="text-zinc-400">
                          {isLessonDone ? 'Completed' : 'Study module guide & mark complete when ready'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setCompletedLessons((prev) => ({ ...prev, [lessonKey]: !isLessonDone }));
                            const currIdx = viewingCourse.lessons.findIndex((l) => l.id === currentLesson.id);
                            const nextLesson = viewingCourse.lessons[currIdx + 1];
                            if (!isLessonDone && nextLesson) setActiveLessonId(nextLesson.id);
                          }}
                          className={`px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                            isLessonDone
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-[#E5484D] text-white hover:bg-[#D13A3F]'
                          }`}
                        >
                          {isLessonDone ? 'Completed ✓' : 'Mark Complete'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Modules list */}
              <div className="space-y-2">
                <h4 className="font-display text-sm font-bold text-zinc-500">Modules & Lessons ({viewingCourse.lessons.length})</h4>
                <div className="space-y-2">
                  {viewingCourse.lessons.map((les, idx) => {
                    const done = Boolean(completedLessons[`${viewingCourse.id}:${les.id}`]);
                    return (
                      <div
                        key={les.id}
                        onClick={() => setActiveLessonId(les.id)}
                        className={`p-3 rounded-xl border flex items-center justify-between text-xs cursor-pointer ${
                          activeLessonId === les.id
                            ? 'border-[#E5484D] bg-[#E5484D]/5 font-bold'
                            : 'border-[#E6E6E1] dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-zinc-400">0{idx + 1}</span>
                          <span>{les.title}</span>
                          {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        </div>
                        <span className="text-zinc-400 font-mono-num">{les.durationMinutes} min</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quiz section */}
              {viewingCourse.quiz && viewingCourse.quiz.length > 0 && (
                <div className="pt-4 border-t border-[#E6E6E1] dark:border-zinc-800 space-y-3">
                  <h4 className="font-display text-sm font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#E5484D]" /> Course Knowledge Test & Quiz
                  </h4>
                  {viewingCourse.quiz.map((q, qIdx) => (
                    <div key={q.id} className="p-4 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 space-y-2 text-xs">
                      <div className="font-semibold text-[#111110] dark:text-zinc-100">{q.question}</div>
                      <div className="space-y-1.5">
                        {q.options.map((opt, oIdx) => (
                          <label key={oIdx} className="flex items-center gap-2 p-2 rounded-lg hover:bg-white dark:hover:bg-zinc-800 cursor-pointer">
                            <input
                              type="radio"
                              name={`quiz_${qIdx}`}
                              checked={quizAnswers[qIdx] === oIdx}
                              onChange={() => {
                                setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }));
                                setQuizResult(null);
                              }}
                              className="accent-[#E5484D]"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  {quizResult && (
                    <div
                      className={`p-3 rounded-xl text-xs font-semibold ${
                        quizResult.passed
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      Score: {quizResult.correct}/{quizResult.total} ({quizResult.scorePct}%).{' '}
                      {quizResult.passed
                        ? 'Passed! Verified course completion recorded.'
                        : 'Review the lesson notes and try again (80% required to pass).'}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const questions = viewingCourse.quiz || [];
                      if (questions.some((_, idx) => quizAnswers[idx] === undefined)) {
                        setFeedback('Please answer all quiz questions before submitting.');
                        return;
                      }
                      const correct = questions.reduce(
                        (acc, q, idx) => acc + (quizAnswers[idx] === q.correctOptionIndex ? 1 : 0),
                        0,
                      );
                      const scorePct = Math.round((correct / questions.length) * 100);
                      const passed = scorePct >= 80;
                      setQuizResult({ scorePct, correct, total: questions.length, passed });
                      setFeedback(
                        passed
                          ? `Quiz passed with ${scorePct}% (${correct}/${questions.length}).`
                          : `Quiz scored ${scorePct}% (${correct}/${questions.length}). Try again to pass.`,
                      );
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#E5484D] text-white text-xs font-semibold hover:bg-[#D13A3F] cursor-pointer"
                  >
                    Submit Quiz Answers
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Apply Job Modal */}
      {applyingJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Apply for {applyingJob.title}</h3>
            <form onSubmit={handleApplyJob} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Resume / Experience Summary</label>
                <textarea
                  rows={4}
                  required
                  value={resumeSummary}
                  onChange={(e) => setResumeSummary(e.target.value)}
                  placeholder="Describe your relevant skills, past work, and experience..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none text-xs"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Portfolio or GitHub URL</label>
                <input
                  type="text"
                  value={portfolioLink}
                  onChange={(e) => setPortfolioLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyingJob(null)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Book Service Modal */}
      {bookingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#141417] border border-[#E6E6E1] dark:border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold">Book {bookingService.title}</h3>
            <form onSubmit={handleBookService} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Preferred Appointment Date</label>
                <input
                  type="date"
                  required
                  value={appointmentDate}
                  onChange={(e) => setAppointmentDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Project Brief / Client Notes</label>
                <textarea
                  rows={3}
                  required
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="Detail your requirements, project scope, and deadlines..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F4F0] dark:bg-zinc-900 outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookingService(null)}
                  className="px-4 py-2 text-zinc-500 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5484D] text-white font-semibold hover:bg-[#D13A3F] cursor-pointer"
                >
                  Confirm Booking (${bookingService.rateUsdPerHour}/hr)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

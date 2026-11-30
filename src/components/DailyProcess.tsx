import React, { useState, useEffect } from 'react';
import { Task, TaskCategory, MainTab } from '../types';
import { TaskItem } from './TaskItem';
import { GoalsTimelineModal } from './GoalsTimelineModal';
import { CurriculumImportModal } from './CurriculumImportModal';
import { NotebookManagerModal } from './NotebookManagerModal';
import { getStoredTasks, saveStoredTasks, getTodayDateString } from '../services/storage';
import {
  getStoredNotebooks,
  deleteLearningNotebook,
  updateLearningNotebook
} from '../services/notebookStorage';
import {
  SuperListItem,
  getSuperListItems,
  addSuperListItem,
  toggleSuperListItem,
  deleteSuperListItem,
  importSuperItemToCasual,
  syncSuperListWithDrive,
  SUPER_LIST_INVITE_URL
} from '../services/superListStorage';
import { getStoredToken, getStoredDriveFolderId } from '../services/googleAuth';
import { isBirthdayTaskCheck, extractBirthdayPersonName } from '../services/googleContacts';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  Flame,
  Target,
  CheckCheck,
  Calendar,
  Filter,
  Check,
  FileText,
  ArrowRightLeft,
  Milestone as MilestoneIcon,
  ListTodo,
  ExternalLink,
  Trash2,
  RefreshCw,
  ArrowDownToLine,
  ShoppingBag,
  Sunrise,
  Inbox,
  Brain,
  FolderOpen,
  Lock
} from 'lucide-react';

interface DailyProcessProps {
  tasks: Task[];
  currentDate: string;
  activeTab?: MainTab;
  allTasks?: Task[];
  onToggleComplete: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onDeleteRequest: (task: Task) => void;
  onQuickAddTask: (category: TaskCategory) => void;
  onRescheduleTask?: (task: Task, newDate: string) => void;
  onUpdateTask?: (task: Task) => void;
  onTasksSynced?: (newTasks: Task[], updatedTasks: Task[]) => void;
  overdueTasksCount?: number;
  onOpenMorningReview?: () => void;
  onOpenBirthdaysModal?: () => void;
  onOpenDriveFolderPrompt?: () => void;
  isSessionExpired?: boolean;
  onReconnectGoogle?: () => void;
  onSuperCountChange?: (activeCount: number) => void;
}

const HEBREW_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const HEBREW_MONTHS = [
  'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
  'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'
];

export const DailyProcess: React.FC<DailyProcessProps> = ({
  tasks,
  currentDate,
  activeTab = 'today',
  allTasks,
  onToggleComplete,
  onEditTask,
  onDeleteRequest,
  onQuickAddTask,
  onRescheduleTask,
  onUpdateTask,
  onTasksSynced: _onTasksSynced,
  overdueTasksCount,
  onOpenMorningReview,
  onOpenBirthdaysModal,
  onOpenDriveFolderPrompt,
  isSessionExpired = false,
  onReconnectGoogle,
  onSuperCountChange,
}) => {
  const [showDoneSection, setShowDoneSection] = useState(false);
  const [goalsViewMode, setGoalsViewMode] = useState<'day' | 'week' | 'month'>('day');
  const [isTimelineModalOpen, setIsTimelineModalOpen] = useState(false);
  const [isCurriculumModalOpen, setIsCurriculumModalOpen] = useState(false);
  const [isNotebookManagerOpen, setIsNotebookManagerOpen] = useState(false);
  const [casualViewMode, setCasualViewMode] = useState<'today' | 'super'>('today');
  const [allTasksExpanded, setAllTasksExpanded] = useState<boolean | undefined>(undefined);
  const [weekDraggedTaskId, setWeekDraggedTaskId] = useState<string | null>(null);
  const [weekDragOverDate, setWeekDragOverDate] = useState<string | null>(null);
  const [showWeekBacklog, setShowWeekBacklog] = useState(false);
  const [superItems, setSuperItems] = useState<SuperListItem[]>(() => getSuperListItems());
  const [newSuperText, setNewSuperText] = useState('');
  const [isSuperSyncing, setIsSuperSyncing] = useState(false);
  const [superSyncMessage, setSuperSyncMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [milestoneFilter, setMilestoneFilter] = useState<string>('all');
  const [, setLocalTasksVersion] = useState(0);
  // Fallback to getStoredTasks() if allTasks prop is not passed
  const masterTasks = allTasks || getStoredTasks();

  // Filter tasks for current active view
  const activeTasks = tasks.filter(t => !t.completed);
  const doneTasks = tasks.filter(t => t.completed);

  const mustDoTasks = activeTasks.filter(t => t.category === 'must_do');
  const goalsTasks = activeTasks.filter(t => t.category === 'goals');
  const casualTasks = activeTasks.filter(t => t.category === 'casual');

  const doneMustDoTasks = doneTasks.filter(t => t.category === 'must_do');
  const doneGoalsTasks = doneTasks.filter(t => t.category === 'goals');
  const doneCasualTasks = doneTasks.filter(t => t.category === 'casual');

  const totalMustDoToday = mustDoTasks.length + doneMustDoTasks.length;
  const mustDoProgressPct =
    totalMustDoToday > 0 ? Math.round((doneMustDoTasks.length / totalMustDoToday) * 100) : 0;

  // All goals across all dates (for week and month views)
  const allGoals = masterTasks.filter(t => !t.isDeleted && t.category === 'goals');
  const backlogGoals = allGoals.filter(t => !t.date || t.date === 'backlog');

  // Compute week days for the current week containing currentDate
  const [y, m, d] = currentDate.split('-').map(Number);
  const currentObj = new Date(y, m - 1, d);
  const dayOfWeek = currentObj.getDay(); // 0 = Sunday
  const sunday = new Date(currentObj);
  sunday.setDate(currentObj.getDate() - dayOfWeek);

  const currentWeekDates: { dateStr: string; dayName: string; dayNum: number; isToday: boolean }[] = [];
  for (let i = 0; i < 7; i++) {
    const dayItem = new Date(sunday);
    dayItem.setDate(sunday.getDate() + i);
    const yr = dayItem.getFullYear();
    const mo = String(dayItem.getMonth() + 1).padStart(2, '0');
    const da = String(dayItem.getDate()).padStart(2, '0');
    const dateStr = `${yr}-${mo}-${da}`;
    currentWeekDates.push({
      dateStr,
      dayName: HEBREW_DAYS[dayItem.getDay()],
      dayNum: dayItem.getDate(),
      isToday: dateStr === currentDate,
    });
  }

  // Week goals calculations
  const weekDatesList = currentWeekDates.map(w => w.dateStr);
  const weekGoals = allGoals.filter(g => weekDatesList.includes(g.date));
  const weekTotalMinutes = weekGoals.reduce((sum, g) => sum + (g.durationMinutes || 0), 0);
  const weekCompletedGoals = weekGoals.filter(g => g.completed);
  const weekCompletedMinutes = weekCompletedGoals.reduce((sum, g) => sum + (g.durationMinutes || 0), 0);

  // Month goals calculations
  const currentMonthPrefix = currentDate.substring(0, 7);
  const monthGoals = allGoals.filter(g => g.date.startsWith(currentMonthPrefix));
  const monthTotalMinutes = monthGoals.reduce((sum, g) => sum + (g.durationMinutes || 0), 0);
  const monthCompletedGoals = monthGoals.filter(g => g.completed);

  // Unique milestones for filter
  const uniqueMilestones = Array.from(
    new Set(allGoals.map(g => g.milestoneTitle?.trim()).filter(Boolean) as string[])
  );

  // Reschedule handler
  const handleReschedule = (task: Task, targetDate: string) => {
    if (onRescheduleTask) {
      onRescheduleTask(task, targetDate);
    } else {
      const stored = getStoredTasks();
      const updated = stored.map(t =>
        t.id === task.id
          ? { ...t, date: targetDate, updatedAt: new Date().toISOString() }
          : t
      );
      saveStoredTasks(updated);
      setLocalTasksVersion(v => v + 1);
    }
  };

  // Milestone deletion handler (purge all tasks or unlink milestone)
  const handleDeleteMilestone = (milestoneName: string, mode: 'purge' | 'unlink') => {
    const now = new Date().toISOString();
    const stored = getStoredTasks();
    const isMatching = (t: Task) => {
      const ms = t.milestoneTitle?.trim() || 'יעדים כלליים (ללא אבן דרך)';
      return ms === milestoneName || t.milestoneTitle?.trim() === milestoneName;
    };

    let updatedTasks: Task[] = [];
    if (mode === 'purge') {
      updatedTasks = stored
        .filter(t => !t.isDeleted && isMatching(t))
        .map(t => ({ ...t, isDeleted: true, updatedAt: now }));
    } else {
      updatedTasks = stored
        .filter(t => !t.isDeleted && isMatching(t))
        .map(t => ({ ...t, milestoneTitle: undefined, updatedAt: now }));
    }

    if (updatedTasks.length > 0) {
      const map = new Map(stored.map(t => [t.id, t]));
      updatedTasks.forEach(t => map.set(t.id, t));
      const newStored = Array.from(map.values());
      saveStoredTasks(newStored);
      if (_onTasksSynced) {
        _onTasksSynced([], updatedTasks);
      } else {
        setLocalTasksVersion(v => v + 1);
      }
    }

    // Also update any matching learning notebooks
    try {
      const nbs = getStoredNotebooks();
      const matchNb = nbs.find(nb => (nb.milestoneTitle || nb.title)?.trim() === milestoneName);
      if (matchNb) {
        if (mode === 'purge') {
          deleteLearningNotebook(matchNb.id);
        } else {
          updateLearningNotebook(matchNb.id, { milestoneTitle: 'יעדים כלליים' });
        }
      }
    } catch {
      // ignore
    }
  };

  const handleImportCurriculumTasks = (newTasks: Task[]) => {
    const stored = getStoredTasks();
    const updated = [...newTasks, ...stored];
    saveStoredTasks(updated);
    if (_onTasksSynced) {
      _onTasksSynced(newTasks, []);
    } else {
      setLocalTasksVersion(v => v + 1);
    }
  };

  const handleScheduleNotebookStage = (newTask: Task | Task[]) => {
    const incoming = Array.isArray(newTask) ? newTask : [newTask];
    if (incoming.length === 0) return;

    const stored = getStoredTasks();
    const map = new Map(stored.map(t => [t.id, t]));
    const updatedList: Task[] = [];
    const newList: Task[] = [];

    incoming.forEach(t => {
      // Find by matching id or matching stage title
      const existingByTitle = Array.from(map.values()).find(
        x => !x.isDeleted && x.title.trim().toLowerCase() === t.title.trim().toLowerCase()
      );

      if (map.has(t.id)) {
        map.set(t.id, t);
        updatedList.push(t);
      } else if (existingByTitle) {
        const merged: Task = {
          ...existingByTitle,
          date: t.date,
          category: 'goals',
          durationMinutes: t.durationMinutes || existingByTitle.durationMinutes || 20,
          milestoneTitle: t.milestoneTitle || existingByTitle.milestoneTitle,
          link: t.link || existingByTitle.link,
          updatedAt: new Date().toISOString()
        };
        map.set(existingByTitle.id, merged);
        updatedList.push(merged);
      } else {
        map.set(t.id, t);
        newList.push(t);
      }
    });

    const finalTasks = Array.from(map.values());
    saveStoredTasks(finalTasks);
    if (_onTasksSynced) {
      _onTasksSynced(newList, updatedList);
    }
    setLocalTasksVersion(v => v + 1);
  };

  // Operational Super List handlers
  const activeSuperItems = superItems.filter(i => !i.completed);
  const completedSuperItems = superItems.filter(i => i.completed);

  useEffect(() => {
    onSuperCountChange?.(activeSuperItems.length);
  }, [activeSuperItems.length, onSuperCountChange]);

  const handleAddSuperItemInline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSuperText.trim()) return;
    addSuperListItem(newSuperText.trim());
    setNewSuperText('');
    setSuperItems(getSuperListItems());
  };

  const handleToggleSuperItemInline = (id: string) => {
    const updated = toggleSuperListItem(id);
    setSuperItems(updated);
  };

  const handleDeleteSuperItemInline = (id: string) => {
    const updated = deleteSuperListItem(id);
    setSuperItems(updated);
  };

  const handleInPlaceTaskUpdate = (updatedTask: Task) => {
    if (onUpdateTask) {
      onUpdateTask(updatedTask);
      return;
    }
    const stored = getStoredTasks();
    const updated = stored.map(t => (t.id === updatedTask.id ? updatedTask : t));
    saveStoredTasks(updated);
    if (_onTasksSynced) {
      _onTasksSynced([], [updatedTask]);
    }
    setLocalTasksVersion(v => v + 1);
  };

  const handleImportSuperInline = (item: SuperListItem) => {
    const newTask = importSuperItemToCasual(item, currentDate);
    if (_onTasksSynced) {
      _onTasksSynced([newTask], []);
    }
    setLocalTasksVersion(v => v + 1);
    setSuperSyncMessage({ text: `"${item.text}" נוסף לסידורים של היום!` });
    setTimeout(() => setSuperSyncMessage(null), 3000);
  };

  const handleSyncSuperInline = async () => {
    setIsSuperSyncing(true);
    setSuperSyncMessage(null);
    try {
      const token = getStoredToken();
      const driveFolderId = getStoredDriveFolderId();
      if (!token?.access_token || !driveFolderId) {
        const loaded = getSuperListItems();
        setSuperItems(loaded);
        setSuperSyncMessage({
          text: !driveFolderId && token?.access_token
            ? 'הרשימה רועננה מקומית (הגדירי תיקיית Drive ב-⚙️ לסנכרון ענן)'
            : 'הרשימה רועננה מקומית'
        });
      } else {
        const res = await syncSuperListWithDrive(driveFolderId, token.access_token);
        setSuperItems(res.items);
        setSuperSyncMessage({ text: `סונכרנו ${res.items.length} פריטים מול הענן!` });
      }
    } catch {
      setSuperSyncMessage({ text: 'שגיאה בסנכרון מול הענן', isError: true });
    } finally {
      setIsSuperSyncing(false);
      setTimeout(() => setSuperSyncMessage(null), 3500);
    }
  };

  // Google Calendar meetings count for today
  const calendarTasksForDay = tasks.filter(t => !t.isDeleted && t.id.startsWith('gcal-'));
  const calendarMeetingsCount = calendarTasksForDay.length;

  // Birthday tasks for current displayed day ONLY
  const birthdayTasksForDay = tasks.filter(
    t => !t.isDeleted && isBirthdayTaskCheck(t)
  );
  const birthdaysCount = birthdayTasksForDay.length;

  // Filter goals for display
  const filteredGoalsForDay =
    milestoneFilter === 'all'
      ? goalsTasks
      : goalsTasks.filter(g => g.milestoneTitle?.trim() === milestoneFilter);

  return (
    <div className="space-y-5 pb-4">
      {/* Morning Rollover Notification Banner - Today Tab Only */}
      {activeTab === 'today' && !isSessionExpired && overdueTasksCount !== undefined && overdueTasksCount > 0 && currentDate === getTodayDateString() && (
        <div className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/5 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-slate-900 border border-amber-300 dark:border-amber-800 flex items-center justify-between gap-3 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Sunrise className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
                נמצאו {overdueTasksCount} משימות מיום קודם שטרם הושלמו
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                העבירי אותן לתכנון של היום או סמני מה שכבר בוצע
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMorningReview}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs shrink-0 shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Sunrise className="w-3.5 h-3.5" />
            <span>סקור משימות</span>
          </button>
        </div>
      )}

      {/* Birthday Celebration Banner - ONLY displayed on Today Tab on the exact day of the birthday */}
      {activeTab === 'today' && !isSessionExpired && birthdaysCount > 0 && (
        <div className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-pink-500/15 via-rose-500/10 to-purple-500/10 dark:from-pink-950/40 dark:via-rose-950/30 dark:to-slate-900 border border-pink-300 dark:border-pink-800/80 flex items-center justify-between gap-3 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-pink-500/20 text-pink-600 dark:text-pink-400 flex items-center justify-center text-lg shrink-0">
              🎂
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-pink-950 dark:text-pink-100 truncate">
                {birthdaysCount === 1
                  ? `היום יום הולדת ל${extractBirthdayPersonName(birthdayTasksForDay[0].title, birthdayTasksForDay[0].contactName)}! 🎉`
                  : `היום יום הולדת ל-${birthdayTasksForDay.map(t => extractBirthdayPersonName(t.title, t.contactName)).join(', ')}! 🎉`}
              </div>
              <p className="text-[11px] text-pink-700 dark:text-pink-300 truncate">
                ברכות מוכנות לשליחה ישירה בוואטסאפ מחכות לך כאן למטה 💌
              </p>
            </div>
          </div>
          {onOpenBirthdaysModal && (
            <button
              type="button"
              onClick={onOpenBirthdaysModal}
              className="px-3 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-700 active:scale-95 text-white font-bold text-xs shrink-0 shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>מרכז ברכות 💌</span>
            </button>
          )}
        </div>
      )}

      {/* 0. SESSION EXPIRED NOTIFICATION & RECONNECT BANNER */}
      {isSessionExpired ? (
        <div className="p-6 sm:p-8 bg-gradient-to-b from-amber-500/10 via-orange-500/10 to-amber-500/5 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-slate-900/40 border-2 border-amber-500/50 dark:border-amber-500/40 rounded-3xl shadow-xl text-center space-y-4 my-4 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="w-16 h-16 mx-auto bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center shadow-inner">
            <Lock className="w-8 h-8 stroke-[2.2]" />
          </div>

          <div className="space-y-2 max-w-lg mx-auto">
            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
              פג תוקף החיבור לחשבון Google 🔒
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              בהתאם למדיניות האבטחה של Google, החיבור מתנתק לאחר זמן מה.
              <br />
              <strong className="text-amber-700 dark:text-amber-300">המסך רוקן ממשימות</strong> על מנת להבהיר שהחשבון מנותק ויש להתחבר שוב.
            </p>
          </div>

          {/* Preserved Google Drive Folder Indicator */}
          {getStoredDriveFolderId() ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/15 border border-emerald-500/30 rounded-2xl text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>הקישור לתיקיית Google Drive שלך נשמר במכשיר ויופעל מיד עם ההתחברות</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs text-slate-600 dark:text-slate-400">
              <span>התחברי מחדש לסנכרון יומן ומשימות מול Google</span>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            {onReconnectGoogle && (
              <button
                type="button"
                onClick={onReconnectGoogle}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm rounded-2xl shadow-lg shadow-emerald-600/25 active:scale-95 transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>התחבר מחדש עם Google וטען משימות</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* ========================================================== */}
          {/* TAB 1: סדר היום (TODAY - MUST DO & CALENDAR MEETINGS)      */}
          {/* ========================================================== */}
          {activeTab === 'today' && (
            <div className="space-y-4">
              {/* Sleek M3 Daily Progress Strip */}
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                      {mustDoTasks.length === 0 && totalMustDoToday > 0
                        ? 'כל משימות היום הושלמו! 🎉'
                        : `${mustDoTasks.length} פתוחות להיום`}
                    </span>
                    {totalMustDoToday > 0 && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        הושלמו {doneMustDoTasks.length}/{totalMustDoToday}
                      </span>
                    )}
                  </div>

                  {(mustDoTasks.length > 0 || doneMustDoTasks.length > 0) && (
                    <button
                      type="button"
                      onClick={() => setAllTasksExpanded(prev => (prev === true ? false : true))}
                      className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 transition-colors cursor-pointer shrink-0"
                    >
                      {allTasksExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      <span>{allTasksExpanded ? 'כווץ הכל' : 'הרחב הכל'}</span>
                    </button>
                  )}
                </div>

                {totalMustDoToday > 0 && (
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${mustDoProgressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Must Do Section */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                      <Flame className="w-4 h-4 stroke-[2.5]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>סדר היום • Must Do</span>
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300">
                            {mustDoTasks.length}
                          </span>
                        </h2>
                        {calendarMeetingsCount > 0 && (
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                            title="פגישות שסונכרנו מיומן Google Calendar להיום"
                          >
                            <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                            <span>
                              {calendarMeetingsCount === 1
                                ? 'פגישה 1 מסונכרנת'
                                : `${calendarMeetingsCount} פגישות מסונכרנות`}
                            </span>
                          </span>
                        )}
                        {/* Birthdays Pill & Direct Modal Trigger - only shown when someone has a birthday today */}
                        {birthdaysCount > 0 && onOpenBirthdaysModal && (
                          <button
                            type="button"
                            onClick={onOpenBirthdaysModal}
                            className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full bg-pink-50 hover:bg-pink-100 dark:bg-pink-950/70 dark:hover:bg-pink-900/60 text-pink-700 dark:text-pink-300 border border-pink-200 dark:border-pink-800 transition-all cursor-pointer"
                            title="לחצי לפתיחת לוח ימי הולדת וברכות 🎂"
                          >
                            <span className="text-sm leading-none">🎂</span>
                            <span>
                              {birthdaysCount === 1
                                ? `יום הולדת ל${extractBirthdayPersonName(birthdayTasksForDay[0].title, birthdayTasksForDay[0].contactName)} 🎉`
                                : `${birthdaysCount} ימי הולדת היום 🎉`}
                            </span>
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        פגישות, התחייבויות קריטיות ודברים שחייבים לקרות היום
                      </p>
                    </div>
                  </div>
                </div>

                {mustDoTasks.length === 0 ? (
                  <div className="text-center py-8 px-4 bg-white/70 dark:bg-slate-900/60 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
                    אין משימות חובה להיום. לחצי על + להוספת משימה או פגישה.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {mustDoTasks.map(task => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        onToggleComplete={onToggleComplete}
                        onEdit={onEditTask}
                        onDeleteRequest={onDeleteRequest}
                        onUpdateTask={handleInPlaceTaskUpdate}
                        forceExpanded={allTasksExpanded}
                      />
                    ))}
                  </div>
                )}
              </section>

              {/* Collapsible Done Must Do Section */}
              {doneMustDoTasks.length > 0 && (
                <section className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowDoneSection(prev => !prev)}
                    className="w-full flex items-center justify-between text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white py-1 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCheck className="w-4 h-4 text-emerald-500" />
                      <span className="text-xs sm:text-sm font-bold">
                        הושלמו היום ({doneMustDoTasks.length})
                      </span>
                    </div>
                    {showDoneSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {showDoneSection && (
                    <div className="space-y-2.5 pt-1">
                      {doneMustDoTasks.map(task => (
                        <TaskItem
                          key={task.id}
                          task={task}
                          onToggleComplete={onToggleComplete}
                          onEdit={onEditTask}
                          onDeleteRequest={onDeleteRequest}
                          onUpdateTask={handleInPlaceTaskUpdate}
                          forceExpanded={allTasksExpanded}
                        />
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

      {/* ========================================================== */}
      {/* TAB 2: יעדים ולמידה (GOALS & GOOGLELM NOTEBOOKS)           */}
      {/* ========================================================== */}
      {activeTab === 'goals' && (
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0 w-full">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Target className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span className="truncate">יעדים והתפתחות</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 shrink-0">
                  {goalsViewMode === 'day'
                    ? goalsTasks.length
                    : goalsViewMode === 'week'
                    ? weekGoals.length
                    : monthGoals.length}
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                יעדים קטנים ואבני דרך מתוך מסמכי ההתפתחות ב-Google Drive
              </p>
            </div>
          </div>

          {/* Action Bar: Timeline View Switcher (Day | Week | Month) & Timeline Modal Button */}
          <div className="flex items-center flex-wrap gap-1.5 w-full sm:w-auto justify-between sm:justify-start min-w-0">
            {/* View Mode Segmented Control: יום | שבוע | חודש */}
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setGoalsViewMode('day')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  goalsViewMode === 'day'
                    ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                יום
              </button>
              <button
                type="button"
                onClick={() => setGoalsViewMode('week')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  goalsViewMode === 'week'
                    ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                שבוע
              </button>
              <button
                type="button"
                onClick={() => setGoalsViewMode('month')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  goalsViewMode === 'month'
                    ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                חודש
              </button>
            </div>

            {/* Open Full Timeline Planning Modal */}
            <button
              onClick={() => setIsTimelineModalOpen(true)}
              className="p-1.5 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center gap-1 font-semibold transition-colors cursor-pointer"
              title="פתח לוח זמנים מורחב ליעדים"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="hidden md:inline">לוח זמנים</span>
            </button>

            {/* Open NotebookLM Manager & Multi-Topic Learning Hub */}
            <button
              type="button"
              onClick={() => setIsNotebookManagerOpen(true)}
              className="p-1.5 text-xs text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-xl border border-purple-200 dark:border-purple-800 flex items-center gap-1 font-semibold transition-colors cursor-pointer"
              title="ניהול מחברות למידה ב-GoogleLM, עריכת שלבים ושילוב נושאים בכל יום"
            >
              <Brain className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span className="hidden sm:inline">מחברות למידה & GoogleLM</span>
            </button>

            {/* Quick Add Goal */}
            <button
              onClick={() => onQuickAddTask('goals')}
              className="p-1.5 text-xs text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg flex items-center gap-1 font-semibold transition-colors"
              title="הוסף יעד חדש"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">הוסף</span>
            </button>
          </div>
        </div>

        {/* Milestone Quick Filter (if milestones exist) */}
        {uniqueMilestones.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
            <span className="text-[10px] text-slate-400 shrink-0 flex items-center gap-0.5">
              <Filter className="w-3 h-3" />
              <span>סינון:</span>
            </span>
            <button
              type="button"
              onClick={() => setMilestoneFilter('all')}
              className={`text-[11px] px-2.5 py-0.5 rounded-full transition-colors whitespace-nowrap ${
                milestoneFilter === 'all'
                  ? 'bg-emerald-600 text-white font-bold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              הכל
            </button>
            {uniqueMilestones.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMilestoneFilter(m)}
                className={`text-[11px] px-2.5 py-0.5 rounded-full transition-colors whitespace-nowrap ${
                  milestoneFilter === m
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}

        {/* Missing Drive Folder Alert Banner in Goals */}
        {!getStoredDriveFolderId() && onOpenDriveFolderPrompt && (
          <div className="p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent dark:from-emerald-950/40 dark:via-teal-950/30 border border-emerald-300 dark:border-emerald-800 flex items-center justify-between gap-3 shadow-2xs animate-in fade-in">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <FolderOpen className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-100 truncate">
                  חברי את תיקיית היעדים ב-Google Drive
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate">
                  הדביקי את קישור התיקייה לסנכרון יעדים, תוכניות למידה ורשימת סופר
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenDriveFolderPrompt}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs shrink-0 shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span>חברי תיקייה 🔗</span>
            </button>
          </div>
        )}

        {/* === A. DAY VIEW === */}
        {goalsViewMode === 'day' && (
          <div className="space-y-3">
            {filteredGoalsForDay.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setAllTasksExpanded(prev => (prev === true ? false : true))}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 transition-colors cursor-pointer"
                >
                  {allTasksExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  <span>{allTasksExpanded ? 'כווץ הכל' : 'הרחב הכל'}</span>
                </button>
              </div>
            )}

            {filteredGoalsForDay.length === 0 ? (
              <div className="text-center py-6 px-4 bg-white/60 dark:bg-slate-850/60 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs space-y-2">
                <p>לא תוכננו יעדי התפתחות להיום.</p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() => setGoalsViewMode('week')}
                    className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                  >
                    צפה ביעדי השבוע 📅
                  </button>
                  <span>•</span>
                  <button
                    onClick={() => onQuickAddTask('goals')}
                    className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                  >
                    הוסף יעד להיום +
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredGoalsForDay.map(task => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    onToggleComplete={onToggleComplete}
                    onEdit={onEditTask}
                    onDeleteRequest={onDeleteRequest}
                    onUpdateTask={handleInPlaceTaskUpdate}
                    forceExpanded={allTasksExpanded}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* === B. WEEK VIEW === */}
        {goalsViewMode === 'week' && (
          <div className="space-y-3 p-3.5 bg-slate-50/70 dark:bg-slate-850/50 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            {/* Week Progress Bar & Constraints */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  יעדים שתוכננו לשבוע זה: {weekGoals.length} (הושלמו {weekCompletedGoals.length})
                </span>
                {weekTotalMinutes > 0 && (
                  <span className="text-amber-700 dark:text-amber-300 font-semibold bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                    ⏱️ {weekCompletedMinutes} / {weekTotalMinutes} דק׳ הושקעו
                  </span>
                )}
              </div>

              {/* Toggle Backlog Drawer in Week */}
              <button
                type="button"
                onClick={() => setShowWeekBacklog(prev => !prev)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-xl border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showWeekBacklog
                    ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                }`}
              >
                <Inbox className="w-3.5 h-3.5 text-amber-500" />
                <span>בנק יעדים ({backlogGoals.length})</span>
                {showWeekBacklog ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>

            {/* Backlog Drawer for Week View */}
            {showWeekBacklog && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setWeekDragOverDate('backlog');
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    if (weekDragOverDate === 'backlog') setWeekDragOverDate(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || weekDraggedTaskId;
                  if (id) {
                    const task = allGoals.find(t => t.id === id);
                    if (task && task.date !== 'backlog') {
                      handleReschedule(task, 'backlog');
                    }
                  }
                  setWeekDragOverDate(null);
                  setWeekDraggedTaskId(null);
                }}
                className={`p-2.5 rounded-xl border transition-all ${
                  weekDragOverDate === 'backlog'
                    ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-500 ring-2 ring-amber-400'
                    : 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200/70 dark:border-amber-900/40'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200">
                    <Inbox className="w-3.5 h-3.5 text-amber-600" />
                    <span>בנק יעדים ({backlogGoals.length} ממתינים)</span>
                  </div>
                  <span className="text-[10px] text-amber-700/80 dark:text-amber-300/80">
                    גרור/י יעד ליום מסוים, או גרור/י לכאן להחזרה לבנק
                  </span>
                </div>
                {backlogGoals.length === 0 ? (
                  <div className="text-center py-2 text-xs text-amber-700/70 dark:text-amber-400 italic">
                    בנק היעדים ריק. כל היעדים שובצו!
                  </div>
                ) : (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                    {backlogGoals.map(bg => (
                      <div
                        key={bg.id}
                        draggable={!bg.completed}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', bg.id);
                          e.dataTransfer.effectAllowed = 'move';
                          setWeekDraggedTaskId(bg.id);
                        }}
                        onDragEnd={() => {
                          setWeekDraggedTaskId(null);
                          setWeekDragOverDate(null);
                        }}
                        className={`p-1.5 px-2 rounded-lg border text-xs min-w-[170px] max-w-[210px] shrink-0 bg-white dark:bg-slate-850 border-amber-200 dark:border-amber-800 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing ${
                          weekDraggedTaskId === bg.id ? 'opacity-40 scale-95 ring-2 ring-amber-400' : ''
                        }`}
                      >
                        <span className="truncate font-medium flex-1 text-slate-800 dark:text-slate-100" title={bg.title}>
                          {bg.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReschedule(bg, currentDate)}
                          className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold shrink-0 hover:bg-emerald-200 cursor-pointer"
                          title="שבץ להיום"
                        >
                          להיום
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Horizontal 7-Day Timeline Strip (Drag Targets) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 pt-1">
              {currentWeekDates.map((day) => {
                let dayGoals = allGoals.filter(g => g.date === day.dateStr);
                if (milestoneFilter !== 'all') {
                  dayGoals = dayGoals.filter(g => g.milestoneTitle?.trim() === milestoneFilter);
                }

                const isTarget = weekDragOverDate === day.dateStr;

                return (
                  <div
                    key={day.dateStr}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (weekDragOverDate !== day.dateStr) setWeekDragOverDate(day.dateStr);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        if (weekDragOverDate === day.dateStr) setWeekDragOverDate(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const id = e.dataTransfer.getData('text/plain') || weekDraggedTaskId;
                      if (id) {
                        const task = allGoals.find(t => t.id === id);
                        if (task && task.date !== day.dateStr) {
                          handleReschedule(task, day.dateStr);
                        }
                      }
                      setWeekDragOverDate(null);
                      setWeekDraggedTaskId(null);
                    }}
                    className={`p-2.5 rounded-xl border flex flex-col justify-between min-h-[110px] transition-all ${
                      isTarget
                        ? 'border-emerald-500 ring-2 ring-emerald-500/50 bg-emerald-50/80 dark:bg-emerald-950/50 shadow-md scale-[1.01]'
                        : day.isToday
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600 shadow-2xs ring-1 ring-emerald-500/20'
                        : 'bg-white dark:bg-slate-850 border-slate-200/70 dark:border-slate-700/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-100 dark:border-slate-700/50">
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                          {day.dayName}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">{day.dayNum}</span>
                      </div>

                      <div className="space-y-1.5">
                        {dayGoals.map((g) => (
                          <div
                            key={g.id}
                            draggable={!g.completed}
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', g.id);
                              e.dataTransfer.effectAllowed = 'move';
                              setWeekDraggedTaskId(g.id);
                            }}
                            onDragEnd={() => {
                              setWeekDraggedTaskId(null);
                              setWeekDragOverDate(null);
                            }}
                            className={`p-1.5 rounded-lg border text-[11px] leading-tight transition-colors cursor-grab active:cursor-grabbing ${
                              weekDraggedTaskId === g.id
                                ? 'opacity-40 scale-95 ring-2 ring-emerald-500 bg-emerald-100'
                                : g.completed
                                ? 'bg-slate-50 dark:bg-slate-850/60 text-slate-400 line-through border-slate-200 dark:border-slate-700'
                                : 'bg-white dark:bg-slate-850 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                            }`}
                          >
                            <div className="flex items-start gap-1">
                              <button
                                type="button"
                                onClick={() => onToggleComplete(g)}
                                className={`w-3.5 h-3.5 rounded mt-0.5 flex items-center justify-center border shrink-0 cursor-pointer ${
                                  g.completed
                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                    : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {g.completed && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </button>
                              <span
                                onClick={() => onEditTask(g)}
                                className="truncate cursor-pointer hover:text-emerald-600 block flex-1"
                                title={g.title}
                              >
                                {g.title}
                              </span>
                            </div>

                            {/* Reschedule actions */}
                            <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-100 dark:border-slate-800 text-[9px]">
                              {!day.isToday ? (
                                <button
                                  type="button"
                                  onClick={() => handleReschedule(g, currentDate)}
                                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                                  title="העבר לתאריך של היום"
                                >
                                  <ArrowRightLeft className="w-2 h-2" />
                                  <span>להיום</span>
                                </button>
                              ) : <span />}

                              <button
                                type="button"
                                onClick={() => handleReschedule(g, 'backlog')}
                                className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                                title="החזר לבנק היעדים"
                              >
                                <span>לבנק 🏦</span>
                              </button>
                            </div>
                          </div>
                        ))}

                        {dayGoals.length === 0 && (
                          <div className={`text-[10px] text-center py-2 italic rounded-lg border border-dashed ${
                            isTarget ? 'border-emerald-400 text-emerald-600 bg-emerald-50' : 'text-slate-400 border-transparent'
                          }`}>
                            {isTarget ? 'שחרר כאן ⬇' : 'אין יעדים'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* === C. MONTH VIEW === */}
        {goalsViewMode === 'month' && (
          <div className="space-y-3 p-3.5 bg-slate-50/70 dark:bg-slate-850/50 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 dark:text-white">
                סקירת יעדים לחודש {HEBREW_MONTHS[Number(currentMonthPrefix.split('-')[1]) - 1]}
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                הושלמו {monthCompletedGoals.length} מתוך {monthGoals.length} (סה״כ {(monthTotalMinutes / 60).toFixed(1)} שעות)
              </span>
            </div>

            {/* Milestone Breakdown Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {uniqueMilestones.map((milestone) => {
                const msGoals = monthGoals.filter(g => g.milestoneTitle?.trim() === milestone);
                if (msGoals.length === 0) return null;
                const msCompleted = msGoals.filter(g => g.completed).length;
                const msPercent = Math.round((msCompleted / msGoals.length) * 100);

                return (
                  <div
                    key={milestone}
                    className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <MilestoneIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>{milestone}</span>
                      </span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {msCompleted}/{msGoals.length} ({msPercent}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full rounded-full transition-all"
                        style={{ width: `${msPercent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Monthly goals list */}
            <div className="space-y-1.5 pt-1 max-h-60 overflow-y-auto">
              {monthGoals.map((g) => (
                <div
                  key={g.id}
                  className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      onClick={() => onToggleComplete(g)}
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        g.completed
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {g.completed && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>
                    <span
                      onClick={() => onEditTask(g)}
                      className={`truncate cursor-pointer hover:text-emerald-600 ${
                        g.completed ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200 font-medium'
                      }`}
                    >
                      {g.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 shrink-0">
                    <span>{g.date}</span>
                    {g.durationMinutes && (
                      <span className="text-amber-700 dark:text-amber-300">⏱️{g.durationMinutes}דק׳</span>
                    )}
                    {g.link && (
                      <a
                        href={g.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <FileText className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* Collapsible Done Goals Section */}
        {goalsViewMode === 'day' && doneGoalsTasks.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <button
              type="button"
              onClick={() => setShowDoneSection(prev => !prev)}
              className="w-full flex items-center justify-between text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white py-1 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <CheckCheck className="w-4 h-4 text-emerald-500" />
                <span className="text-xs sm:text-sm font-bold">
                  יעדים שהושלמו היום ({doneGoalsTasks.length})
                </span>
              </div>
              {showDoneSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showDoneSection && (
              <div className="space-y-2.5 pt-1">
                {doneGoalsTasks.map(task => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    onToggleComplete={onToggleComplete}
                    onEdit={onEditTask}
                    onDeleteRequest={onDeleteRequest}
                    onUpdateTask={handleInPlaceTaskUpdate}
                    forceExpanded={allTasksExpanded}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {/* ========================================================== */}
      {/* TAB 3: רשימות וסופר (LISTS & SUPER)                        */}
      {/* ========================================================== */}
      {activeTab === 'lists' && (
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>רשימות וסופר</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300">
                    {casualViewMode === 'today' ? casualTasks.length : activeSuperItems.length}
                  </span>
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                סידורים אישיים ורשימת קניות
              </p>
            </div>
          </div>

          {/* Sub-view switcher & expand/collapse */}
          <div className="flex items-center gap-1.5 self-end sm:self-auto flex-wrap">
            {casualViewMode === 'today' && (casualTasks.length > 0 || doneCasualTasks.length > 0) && (
              <button
                type="button"
                onClick={() => setAllTasksExpanded(prev => (prev === true ? false : true))}
                className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-300 transition-colors cursor-pointer"
              >
                {allTasksExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>{allTasksExpanded ? 'כווץ הכל' : 'הרחב הכל'}</span>
              </button>
            )}

            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCasualViewMode('today')}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                  casualViewMode === 'today'
                    ? 'bg-white dark:bg-slate-700 text-sky-700 dark:text-sky-300 shadow-sm font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>סידורים להיום</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
                  {casualTasks.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCasualViewMode('super')}
                className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                  casualViewMode === 'super'
                    ? 'bg-white dark:bg-slate-700 text-sky-700 dark:text-sky-300 shadow-sm font-bold'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ListTodo className="w-3.5 h-3.5 text-sky-500" />
                <span>רשימת סופר</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
                  {activeSuperItems.length}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Sync message alert banner */}
        {superSyncMessage && (
          <div
            className={`p-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-between border transition-all ${
              superSyncMessage.isError
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200 border-rose-200 dark:border-rose-800'
                : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
            }`}
          >
            <span>{superSyncMessage.text}</span>
            <button
              onClick={() => setSuperSyncMessage(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              ✕
            </button>
          </div>
        )}

        {/* === VIEW 1: TODAY'S CASUAL TASKS === */}
        {casualViewMode === 'today' && (
          <div className="space-y-2.5">
            {/* Quick helper banner linking to "סופר" */}
            {activeSuperItems.length > 0 && (
              <div className="p-2.5 px-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50 flex items-center justify-between text-xs transition-colors">
                <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200">
                  <ShoppingBag className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>
                    ברשימת "סופר" ממתינים <strong>{activeSuperItems.length}</strong> פריטים לקנייה/ביצוע
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCasualViewMode('super')}
                  className="px-2.5 py-1 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs flex items-center gap-1 shadow-2xs transition-colors"
                >
                  <span>בחר לרשימה</span>
                  <ArrowRightLeft className="w-3 h-3" />
                </button>
              </div>
            )}

            {casualTasks.length === 0 ? (
              <div className="text-center py-6 px-4 bg-white/60 dark:bg-slate-850/60 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs space-y-2.5">
                <p>אין סידורים מתוכננים להיום.</p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCasualViewMode('super')}
                    className="text-sky-600 dark:text-sky-400 font-semibold hover:underline flex items-center gap-1"
                  >
                    <span>ייבא מרשימת סופר 🛒</span>
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => onQuickAddTask('casual')}
                    className="text-sky-600 dark:text-sky-400 font-semibold hover:underline"
                  >
                    הוסף סידור חדש +
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {casualTasks.map(task => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    onToggleComplete={onToggleComplete}
                    onEdit={onEditTask}
                    onDeleteRequest={onDeleteRequest}
                    onUpdateTask={handleInPlaceTaskUpdate}
                    forceExpanded={allTasksExpanded}
                  />
                ))}
              </div>
            )}

            {/* Collapsible Done Casual Section */}
            {doneCasualTasks.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowDoneSection(prev => !prev)}
                  className="w-full flex items-center justify-between text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white py-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <CheckCheck className="w-4 h-4 text-emerald-500" />
                    <span className="text-xs sm:text-sm font-bold">
                      סידורים שהושלמו היום ({doneCasualTasks.length})
                    </span>
                  </div>
                  {showDoneSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showDoneSection && (
                  <div className="space-y-2.5 pt-1">
                    {doneCasualTasks.map(task => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        onToggleComplete={onToggleComplete}
                        onEdit={onEditTask}
                        onDeleteRequest={onDeleteRequest}
                        onUpdateTask={handleInPlaceTaskUpdate}
                        forceExpanded={allTasksExpanded}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* === VIEW 2: EMBEDDED OPERATIONAL LIST ("רשימת סופר") === */}
        {casualViewMode === 'super' && (
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-850 border border-sky-200/80 dark:border-sky-900/60 shadow-sm space-y-3.5">
            {/* Toolbar */}
            <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <ListTodo className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span>רשימת סופר</span>
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {activeSuperItems.length} פתוחים • {completedSuperItems.length} הושלמו
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {/* Sync Button */}
                <button
                  type="button"
                  onClick={handleSyncSuperInline}
                  disabled={isSuperSyncing}
                  className="px-2.5 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-xl border border-sky-200 dark:border-sky-800 flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                  title="סנכרן רשימת סופר מול Drive"
                >
                  <RefreshCw className={`w-3 h-3 ${isSuperSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSuperSyncing ? 'מסנכרן...' : 'סנכרן'}</span>
                </button>

                {/* External link */}
                <a
                  href={SUPER_LIST_INVITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 text-xs text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors flex items-center gap-1 font-medium"
                  title="פתח קישור חיצוני לרשימה"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span className="hidden sm:inline">קישור חיצוני</span>
                </a>
              </div>
            </div>

            {/* Quick Add Bar */}
            <form onSubmit={handleAddSuperItemInline} className="flex gap-2">
              <input
                type="text"
                value={newSuperText}
                onChange={(e) => setNewSuperText(e.target.value)}
                placeholder="הוסף מצרך או סידור לרשימת סופר..."
                className="flex-1 px-3 py-1.5 text-xs sm:text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={!newSuperText.trim()}
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1 transition-colors shrink-0 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>הוסף</span>
              </button>
            </form>

            {/* Active Items */}
            <div className="space-y-1.5">
              {activeSuperItems.length === 0 ? (
                <div className="text-center py-4 text-slate-400 text-xs italic">
                  אין פריטים פתוחים ברשימת סופר
                </div>
              ) : (
                activeSuperItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-2 sm:p-2.5 bg-slate-50/80 dark:bg-slate-800/80 rounded-xl border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 text-xs sm:text-sm group hover:border-sky-300 dark:hover:border-sky-700 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => handleToggleSuperItemInline(item.id)}
                        className="w-4 h-4 rounded border border-slate-300 dark:border-slate-600 hover:border-sky-500 flex items-center justify-center shrink-0 transition-colors"
                        title="סמן כבוצע"
                      >
                        {item.completed && <Check className="w-3 h-3 text-sky-600" />}
                      </button>
                      <span className="truncate text-slate-800 dark:text-slate-100 font-medium">
                        {item.text}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleImportSuperInline(item)}
                        className="px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300 bg-sky-100/80 hover:bg-sky-200/90 dark:bg-sky-950/80 dark:hover:bg-sky-900 rounded-lg flex items-center gap-1 transition-colors shadow-2xs"
                        title="ייבא כסידור להיום"
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                        <span>להיום</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSuperItemInline(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title="מחק פריט"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Completed Items */}
            {completedSuperItems.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  הושלמו ({completedSuperItems.length})
                </div>
                {completedSuperItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-1.5 px-2 bg-slate-50/40 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => handleToggleSuperItemInline(item.id)}
                        className="w-3.5 h-3.5 rounded bg-sky-500 border-sky-500 text-white flex items-center justify-center shrink-0"
                        title="החזר לפעיל"
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </button>
                      <span className="truncate text-slate-400 line-through">
                        {item.text}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSuperItemInline(item.id)}
                      className="p-1 text-slate-300 hover:text-rose-500 rounded-lg transition-colors"
                      title="מחק"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}
      </>
      )}

      {/* 5. GOALS TIMELINE MODAL */}
      <GoalsTimelineModal
        isOpen={isTimelineModalOpen}
        currentDate={currentDate}
        allTasks={masterTasks}
        onClose={() => setIsTimelineModalOpen(false)}
        onToggleComplete={onToggleComplete}
        onEditTask={onEditTask}
        onQuickAddGoal={() => {
          setIsTimelineModalOpen(false);
          onQuickAddTask('goals');
        }}
        onRescheduleGoal={handleReschedule}
        onDeleteMilestone={handleDeleteMilestone}
      />

      {/* 6. CURRICULUM / NOTEBOOKLM IMPORTER MODAL */}
      <CurriculumImportModal
        isOpen={isCurriculumModalOpen}
        currentDate={currentDate}
        onClose={() => setIsCurriculumModalOpen(false)}
        onImportTasks={handleImportCurriculumTasks}
      />

      {/* 7. NOTEBOOKLM MULTI-PROGRAM MANAGER MODAL */}
      <NotebookManagerModal
        isOpen={isNotebookManagerOpen}
        currentDate={currentDate}
        allTasks={masterTasks}
        onClose={() => setIsNotebookManagerOpen(false)}
        onScheduleStage={handleScheduleNotebookStage}
      />
    </div>
  );
};

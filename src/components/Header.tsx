import React, { useState, useEffect } from 'react';
import {
  Settings,
  BarChart3,
  CheckSquare,
  Calendar,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  RefreshCw,
  LogIn,
  Sunrise,
  Bell,
  Shield,
  FileText,
  MoreVertical,
} from 'lucide-react';
import { formatDateDisplayHebrew, getTodayDateString } from '../services/storage';
import { GoogleUser } from '../services/googleAuth';

interface HeaderProps {
  currentDate: string;
  onDateChange: (date: string) => void;
  activeView: 'process' | 'stats';
  onViewChange: (view: 'process' | 'stats') => void;
  isDark: boolean;
  onToggleTheme: () => void;
  // Morning Review
  overdueTasksCount?: number;
  onOpenMorningReview?: () => void;
  // Google Auth & Sync
  googleUser: GoogleUser | null;
  isGoogleConnected?: boolean;
  isSyncing: boolean;
  onConnectGoogle: () => void;
  onSyncGoogle: () => void;
  onLogoutGoogle: () => void;
  // Notifications
  onOpenNotificationSettings?: () => void;
  areNotificationsEnabled?: boolean;
  // Birthdays & Greetings
  onOpenBirthdaysModal?: () => void;
  birthdaysTodayCount?: number;
  // Security & Disconnect
  onOpenSecurityModal?: () => void;
  // Privacy Policy & Open Source Licenses
  onOpenPrivacyLegal?: () => void;
  // Display & Font Settings
  onOpenDisplaySettings?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentDate,
  onDateChange,
  activeView,
  onViewChange,
  isDark: _isDark,
  onToggleTheme,
  overdueTasksCount,
  onOpenMorningReview,
  googleUser,
  isGoogleConnected = true,
  isSyncing,
  onConnectGoogle,
  onSyncGoogle,
  onLogoutGoogle,
  onOpenNotificationSettings,
  areNotificationsEnabled,
  onOpenBirthdaysModal,
  birthdaysTodayCount,
  onOpenSecurityModal,
  onOpenPrivacyLegal,
  onOpenDisplaySettings,
}) => {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const isToday = currentDate === getTodayDateString();

  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMoreMenuOpen]);

  const handlePrevDay = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() - 1);
    onDateChange(d.toISOString().split('T')[0]);
  };

  const handleNextDay = () => {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + 1);
    onDateChange(d.toISOString().split('T')[0]);
  };

  const handleGoToday = () => {
    onDateChange(getTodayDateString());
  };

  const closeAndRun = (cb?: () => void) => {
    setIsMoreMenuOpen(false);
    cb?.();
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 shadow-sm transition-colors w-full overflow-hidden">
        <div className="max-w-3xl mx-auto px-2.5 sm:px-4 py-2">
          {/* Row 1: M3 Top App Bar - Brand & Essential Controls */}
          <div className="flex items-center justify-between gap-2 min-w-0 w-full">
            {/* Logo & App Name */}
            <div className="flex items-center gap-2 min-w-0 shrink">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 shrink-0">
                <CheckSquare className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight truncate tracking-tight">
                  Daily
                </h1>
                {activeView === 'stats' && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 shrink-0">
                    סטטיסטיקה
                  </span>
                )}
              </div>
            </div>

            {/* Clean Control Cluster (max 4 touch targets) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* 1. Google Sync / Connect Control */}
              {googleUser ? (
                isGoogleConnected ? (
                  <button
                    type="button"
                    onClick={onSyncGoogle}
                    disabled={isSyncing}
                    className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                    title="סנכרן כעת מול Google Drive, Calendar & Contacts"
                    aria-label="סנכרן מול Google"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onConnectGoogle}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-xs font-bold shadow-sm transition-all cursor-pointer"
                    title="תוקף החיבור פג — לחצי כאן לחידוש החיבור והסנכרון בלחיצה אחת"
                  >
                    <LogIn className="w-3.5 h-3.5 stroke-[2.5] text-amber-600 dark:text-amber-400" />
                    <span>חדש חיבור</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={onConnectGoogle}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
                  title="התחברות לחשבון Google כדי לסנכרן יומן ומסמכי יעדים"
                >
                  <LogIn className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>התחבר</span>
                </button>
              )}

              {/* 2. Birthdays Hub - ONLY shown on days when there are birthdays today */}
              {onOpenBirthdaysModal && Boolean(birthdaysTodayCount && birthdaysTodayCount > 0) && (
                <button
                  type="button"
                  onClick={onOpenBirthdaysModal}
                  className="p-2 text-slate-600 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-pink-950/50 rounded-xl transition-colors relative cursor-pointer group"
                  title={`יש היום ${birthdaysTodayCount} ימי הולדת! 🎂`}
                  aria-label="ימי הולדת היום"
                >
                  <span className="text-base group-hover:scale-110 transition-transform inline-block leading-none">
                    🎂
                  </span>
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-pink-500 text-white text-[9px] font-black flex items-center justify-center animate-bounce shadow-sm">
                    {birthdaysTodayCount}
                  </span>
                </button>
              )}

              {/* 3. Settings Gear (Display, Fonts & Drive Folder) */}
              <button
                type="button"
                onClick={onOpenDisplaySettings || onToggleTheme}
                className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer group"
                aria-label="הגדרות תצוגה, מצב יום/לילה ותיקיית Drive"
                title="הגדרות תצוגה, גופן ותיקיית Drive"
              >
                <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-transform group-hover:rotate-45" />
              </button>

              {/* 4. M3 Overflow Menu Trigger */}
              <button
                type="button"
                onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                aria-expanded={isMoreMenuOpen}
                aria-haspopup="menu"
                aria-label="תפריט אפשרויות נוספות"
                title="אפשרויות נוספות"
                className={`p-2 rounded-xl transition-colors relative cursor-pointer ${
                  isMoreMenuOpen
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
                {activeView === 'stats' && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-500 absolute top-1.5 right-1.5"
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </div>

          {/* Row 2: Slim Date Strip (Process) or Back Strip (Stats) */}
          {activeView === 'process' ? (
            <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 w-full min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                {/* Interactive Date Picker Chip */}
                <div
                  className="relative group/date flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/60 dark:hover:bg-slate-800 border border-slate-200/70 dark:border-slate-700/70 transition-all cursor-pointer min-w-0"
                  title="לחצי לבחירת יום בלוח השנה"
                >
                  <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 group-hover/date:scale-110 transition-transform" />
                  <span className="text-xs sm:text-sm font-bold truncate text-slate-800 dark:text-slate-100 select-none">
                    {formatDateDisplayHebrew(currentDate)}
                  </span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0 group-hover/date:text-slate-600 dark:group-hover/date:text-slate-200 transition-colors" />

                  <input
                    type="date"
                    value={currentDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        onDateChange(e.target.value);
                      }
                    }}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                    aria-label="בחר יום בלוח השנה"
                    title="בחר יום בלוח השנה"
                  />
                </div>

                {/* Morning Review Quick Access Chip */}
                {overdueTasksCount !== undefined && overdueTasksCount > 0 && isToday && (
                  <button
                    type="button"
                    onClick={onOpenMorningReview}
                    className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200 bg-amber-100 dark:bg-amber-950 border border-amber-300 dark:border-amber-700/80 rounded-lg shrink-0 animate-pulse cursor-pointer"
                    title="נמצאו משימות שלא הושלמו מיום קודם - פתח סקירת בוקר"
                  >
                    <Sunrise className="w-3 h-3 text-amber-600 stroke-[2.5]" />
                    <span>({overdueTasksCount})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {!isToday && (
                  <button
                    type="button"
                    onClick={handleGoToday}
                    className="px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors ml-0.5 cursor-pointer"
                  >
                    היום
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePrevDay}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-400 transition-colors cursor-pointer"
                  title="יום קודם"
                  aria-label="יום קודם"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextDay}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-400 transition-colors cursor-pointer"
                  title="יום הבא"
                  aria-label="יום הבא"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 w-full">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>סטטיסטיקה והתקדמות</span>
              </div>
              <button
                type="button"
                onClick={() => onViewChange('process')}
                className="px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition-colors cursor-pointer"
              >
                חזרה לסדר היום
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Overflow Menu Backdrop & Popover (outside header overflow-hidden so never clipped) */}
      {isMoreMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsMoreMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            className="fixed top-14 inset-x-0 z-50 pointer-events-none"
            dir="rtl"
          >
            <div className="max-w-3xl mx-auto px-3 flex justify-end">
              <div
                role="menu"
                className="pointer-events-auto w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 text-right"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    closeAndRun(() =>
                      onViewChange(activeView === 'process' ? 'stats' : 'process')
                    )
                  }
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  {activeView === 'process' ? (
                    <>
                      <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>סטטיסטיקה והתקדמות</span>
                    </>
                  ) : (
                    <>
                      <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>חזרה לסדר היום</span>
                    </>
                  )}
                </button>

                {onOpenNotificationSettings && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => closeAndRun(onOpenNotificationSettings)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Bell
                        className={`w-4 h-4 shrink-0 ${
                          areNotificationsEnabled
                            ? 'text-amber-500 dark:text-amber-400'
                            : 'text-slate-400'
                        }`}
                      />
                      <span>התרעות וצלילים</span>
                    </span>
                    {areNotificationsEnabled && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300">
                        פעיל
                      </span>
                    )}
                  </button>
                )}

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeAndRun(onOpenSecurityModal || onLogoutGoogle)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>אבטחה והתנתקות מ-Google</span>
                </button>

                {onOpenPrivacyLegal && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => closeAndRun(onOpenPrivacyLegal)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>הצהרת פרטיות וקוד פתוח</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
};

import React from 'react';
import { CheckSquare, Target, ShoppingBag } from 'lucide-react';
import { MainTab } from '../types';

interface NavigationBottomBarProps {
  activeTab: MainTab;
  isStatsView: boolean;
  todayCount: number;
  goalsCount: number;
  listsCount: number;
  onSelectTab: (tab: MainTab) => void;
}

export const NavigationBottomBar: React.FC<NavigationBottomBarProps> = ({
  activeTab,
  isStatsView,
  todayCount,
  goalsCount,
  listsCount,
  onSelectTab,
}) => {
  const tabs: {
    id: MainTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count: number;
  }[] = [
    { id: 'today', label: 'סדר היום', icon: CheckSquare, count: todayCount },
    { id: 'goals', label: 'יעדים', icon: Target, count: goalsCount },
    { id: 'lists', label: 'רשימות', icon: ShoppingBag, count: listsCount },
  ];

  return (
    <nav
      dir="rtl"
      aria-label="ניווט ראשי"
      className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200/80 dark:border-slate-800 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)] safe-area-bottom w-full max-w-full overflow-x-hidden"
    >
      <div className="max-w-3xl mx-auto px-2 h-16 grid grid-cols-3 items-center">
        {tabs.map((tab) => {
          const isActive = !isStatsView && activeTab === tab.id;
          const Icon = tab.icon;
          const formattedCount = tab.count > 99 ? '99+' : String(tab.count);

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className="group flex flex-col items-center justify-center h-full w-full py-1 cursor-pointer select-none focus:outline-none"
            >
              {/* M3 Active Indicator Pill */}
              <div
                className={`w-14 h-8 rounded-full flex items-center justify-center relative transition-all duration-200 ${
                  isActive
                    ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-transparent text-slate-500 dark:text-slate-400 group-hover:bg-slate-100 dark:group-hover:bg-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />

                {tab.count > 0 && (
                  <span
                    className={`absolute -top-1 left-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center leading-none transition-colors ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {formattedCount}
                  </span>
                )}
              </div>

              {/* Navigation Label */}
              <span
                className={`text-[11px] leading-tight mt-0.5 transition-colors ${
                  isActive
                    ? 'font-bold text-emerald-700 dark:text-emerald-300'
                    : 'font-medium text-slate-500 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

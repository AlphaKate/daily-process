import React from 'react';
import { Mic, Plus } from 'lucide-react';
import { MainTab, TaskCategory } from '../types';

interface FloatingActionButtonProps {
  activeTab: MainTab;
  onAddTask: (category: TaskCategory) => void;
  onOpenVoiceTask: () => void;
}

const TAB_CREATE_CONFIG: Record<MainTab, { category: TaskCategory; label: string }> = {
  today: { category: 'must_do', label: 'הוסף משימה להיום' },
  goals: { category: 'goals', label: 'הוסף יעד חדש' },
  lists: { category: 'casual', label: 'הוסף סידור חדש' },
};

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({
  activeTab,
  onAddTask,
  onOpenVoiceTask,
}) => {
  const { category: targetCategory, label: addLabel } = TAB_CREATE_CONFIG[activeTab];

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] inset-x-0 z-30 pointer-events-none"
      dir="rtl"
    >
      <div className="max-w-3xl mx-auto px-4 flex justify-end">
        <div className="pointer-events-auto flex flex-col items-center gap-2.5">
          {/* Small Secondary FAB: Voice Task */}
          <button
            type="button"
            onClick={onOpenVoiceTask}
            className="w-11 h-11 rounded-2xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/95 dark:hover:bg-amber-900 text-amber-600 dark:text-amber-300 border border-amber-200/90 dark:border-amber-800 shadow-md hover:shadow-lg active:scale-95 transition-all flex items-center justify-center cursor-pointer"
            title="משימה קולית (דיבור טבעי)"
            aria-label="הוספת משימה קולית"
          >
            <Mic className="w-5 h-5 stroke-[2.2]" />
          </button>

          {/* Standard Primary M3 FAB: Quick Add Task */}
          <button
            type="button"
            onClick={() => onAddTask(targetCategory)}
            className="w-14 h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-lg shadow-emerald-600/30 hover:shadow-xl transition-all flex items-center justify-center cursor-pointer"
            title={addLabel}
            aria-label={addLabel}
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>
        </div>
      </div>
    </div>
  );
};

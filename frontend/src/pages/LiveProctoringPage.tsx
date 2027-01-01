import React from 'react';
import { Camera } from 'lucide-react';
import { LiveProctoringGrid } from '../components/exams/LiveProctoringGrid';

export const LiveProctoringPage: React.FC = () => {
  return (
    <div className="space-y-6 soc-fade-in">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Camera className="h-5 w-5 text-rose-400" />
          <span>Live Proctoring Center</span>
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Monitor active examination sessions and issue real-time invigilator warnings or terminations.
        </p>
      </div>

      <LiveProctoringGrid />
    </div>
  );
};

import React from 'react';
import { Examination } from '../../types';
import { FileSpreadsheet, Calendar, Clock, Award, Users } from 'lucide-react';

interface ExamListProps {
  exams: Examination[];
}

export const ExamList: React.FC<ExamListProps> = ({ exams }) => {
  return (
    <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-md shadow-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-blue-400" />
            <span>Active Examination Schedules & Security Roster</span>
          </h3>
          <p className="text-[11px] text-slate-400 font-mono">
            Administered Under ExamSentinel AI Behavioral Surveillance
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {exams.map((exam) => (
          <div
            key={exam.id}
            className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 transition-all flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-cyan-400 font-mono">{exam.exam_code}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {exam.status}
                </span>
              </div>
              <h4 className="text-sm font-bold text-slate-100 leading-snug">{exam.title}</h4>
              <p className="text-xs text-slate-400 font-medium mt-1">{exam.subject}</p>
            </div>

            <div className="pt-2 border-t border-slate-800/60 grid grid-cols-2 gap-2 text-xs font-mono text-slate-400">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                <span>{exam.duration_minutes} min</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-slate-500" />
                <span>{exam.total_marks} Marks</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

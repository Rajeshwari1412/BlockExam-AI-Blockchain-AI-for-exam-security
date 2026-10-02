import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Examination, QuestionPaper } from '../types';
import { ExamList } from '../components/exams/ExamList';
import { QuestionPaperVault } from '../components/exams/QuestionPaperVault';
import { CandidateExamTerminal } from '../components/exams/CandidateExamTerminal';
import { LiveProctoringGrid } from '../components/exams/LiveProctoringGrid';
import { FileSpreadsheet, Lock, Laptop, Camera, RefreshCw } from 'lucide-react';

export const ExamManagementPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'vault' | 'exams' | 'terminal' | 'proctor'>('vault');
  const [exams, setExams] = useState<Examination[]>([]);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadExamData = async () => {
    setIsLoading(true);
    try {
      const [e, p] = await Promise.all([
        api.getExams(),
        api.getQuestionPaperVault()
      ]);
      setExams(e);
      setPapers(p);
    } catch (err) {
      console.error('Failed to load exams', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadExamData();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-blue-400" />
            <span>Examination Operations & Integrity Suite</span>
          </h1>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Cryptographically Protected Question Vault, Candidate Exam Terminals & Live Proctoring Matrix
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono">
          <button
            onClick={() => setActiveTab('vault')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'vault' ? 'bg-indigo-600 text-white font-bold shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Paper Vault</span>
          </button>

          <button
            onClick={() => setActiveTab('exams')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'exams' ? 'bg-blue-600 text-white font-bold shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Schedules</span>
          </button>

          <button
            onClick={() => setActiveTab('terminal')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'terminal' ? 'bg-cyan-600 text-white font-bold shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Laptop className="h-3.5 w-3.5" />
            <span>Candidate Terminal</span>
          </button>

          <button
            onClick={() => setActiveTab('proctor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              activeTab === 'proctor' ? 'bg-rose-600 text-white font-bold shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Live Proctor Room</span>
          </button>
        </div>
      </div>

      {/* Dynamic Tab Views */}
      {activeTab === 'vault' && (
        <QuestionPaperVault papers={papers} onPaperAccessed={loadExamData} />
      )}

      {activeTab === 'exams' && (
        <ExamList exams={exams} />
      )}

      {activeTab === 'terminal' && (
        <CandidateExamTerminal />
      )}

      {activeTab === 'proctor' && (
        <LiveProctoringGrid />
      )}
    </div>
  );
};

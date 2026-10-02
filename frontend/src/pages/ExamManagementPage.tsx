import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Examination, QuestionPaper } from '../types';
import { ExamList } from '../components/exams/ExamList';
import { QuestionPaperVault } from '../components/exams/QuestionPaperVault';
import { FileSpreadsheet, RefreshCw } from 'lucide-react';

export const ExamManagementPage: React.FC = () => {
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-blue-400" />
            <span>Examination Operations & Confidential Paper Vault</span>
          </h1>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Cryptographically Protected Examination Assets & Real-Time Access Telemetry Hooks
          </p>
        </div>

        <button
          onClick={loadExamData}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh Exams</span>
        </button>
      </div>

      {/* Question Paper Vault */}
      <QuestionPaperVault papers={papers} onPaperAccessed={loadExamData} />

      {/* Examination Schedules */}
      <ExamList exams={exams} />
    </div>
  );
};

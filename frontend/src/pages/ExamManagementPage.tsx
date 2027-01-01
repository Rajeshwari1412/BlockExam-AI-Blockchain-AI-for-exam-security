import React, { useEffect, useMemo, useState } from 'react';
import { Award, Camera, FileSpreadsheet, Laptop, Lock } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Examination, QuestionPaper, RoleType } from '../types';
import { ExamList } from '../components/exams/ExamList';
import { QuestionPaperVault } from '../components/exams/QuestionPaperVault';
import { CandidateExamTerminal } from '../components/exams/CandidateExamTerminal';
import { LiveProctoringGrid } from '../components/exams/LiveProctoringGrid';
import { CandidateCredentialsTable } from '../components/exams/CandidateCredentialsTable';

interface ExamManagementPageProps {
  onVerifyBlockchain?: (uuid: string) => void;
}

type ExamTabId = 'vault' | 'exams' | 'terminal' | 'credentials' | 'proctor';

interface TabDef {
  id: ExamTabId;
  label: string;
  activeClass: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: RoleType[];
}

const TABS: TabDef[] = [
  {
    id: 'vault',
    label: 'Question Papers',
    activeClass: 'bg-indigo-600 text-white shadow',
    icon: Lock,
    roles: ['Super Admin', 'Question Paper Manager', 'Exam Admin', 'Security Analyst'],
  },
  {
    id: 'exams',
    label: 'Exams',
    activeClass: 'bg-blue-600 text-white shadow',
    icon: FileSpreadsheet,
    roles: ['Super Admin', 'Question Paper Manager', 'Exam Admin', 'Security Analyst', 'Invigilator', 'Candidate'],
  },
  {
    id: 'terminal',
    label: 'Take Exam',
    activeClass: 'bg-cyan-600 text-white shadow',
    icon: Laptop,
    roles: ['Candidate', 'Super Admin'],
  },
  {
    id: 'credentials',
    label: 'Certificates',
    activeClass: 'bg-emerald-600 text-white shadow',
    icon: Award,
    roles: ['Super Admin', 'Exam Admin', 'Security Analyst', 'Invigilator', 'Candidate'],
  },
  {
    id: 'proctor',
    label: 'Live Proctoring',
    activeClass: 'bg-rose-600 text-white shadow',
    icon: Camera,
    roles: ['Super Admin', 'Invigilator', 'Exam Admin', 'Security Analyst'],
  },
];

export const ExamManagementPage: React.FC<ExamManagementPageProps> = ({ onVerifyBlockchain }) => {
  const { user } = useAuth();
  const role = user?.role || 'Candidate';

  const allowedTabs = useMemo(
    () => TABS.filter((t) => t.roles.includes(role)),
    [role]
  );

  const defaultTab: ExamTabId =
    role === 'Candidate'
      ? 'exams'
      : role === 'Invigilator'
      ? 'proctor'
      : role === 'Exam Admin'
      ? 'exams'
      : allowedTabs[0]?.id || 'exams';

  const [activeTab, setActiveTab] = useState<ExamTabId>(defaultTab);
  const [exams, setExams] = useState<Examination[]>([]);
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const canSeeVault = allowedTabs.some((t) => t.id === 'vault');

  // Ensure active tab stays valid when switching demo roles
  useEffect(() => {
    if (!allowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(defaultTab);
    }
  }, [role, allowedTabs, activeTab, defaultTab]);

  const loadExamData = async () => {
    setIsLoading(true);
    setError('');
    try {
      const examsList = await api.getExams();
      setExams(examsList);
      if (examsList.length > 0 && (!selectedExamId || !examsList.some((e) => e.id === selectedExamId))) {
        setSelectedExamId(examsList[0].id);
      }
      if (canSeeVault) {
        const paperList = await api.getQuestionPaperVault();
        setPapers(paperList);
      } else {
        setPapers([]);
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load examination data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadExamData();
  }, [role, canSeeVault]);

  const handleLaunchTerminal = (examId: string) => {
    if (!allowedTabs.some((t) => t.id === 'terminal')) return;
    setSelectedExamId(examId);
    setActiveTab('terminal');
  };

  const subtitle =
    role === 'Candidate'
      ? 'View your assigned examinations, start available tests, and access your certificates.'
      : role === 'Invigilator'
      ? 'Monitor assigned examination sessions, candidate activity, and suspicious events.'
      : role === 'Question Paper Manager'
      ? 'Create, organize, seal, and audit blockchain-protected question papers.'
      : 'Schedule examinations, manage sealed question papers, and monitor integrity.';

  return (
    <div className="space-y-6 soc-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-blue-400" />
            <span>{role === 'Candidate' ? 'My Examinations' : 'Exam Management'}</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
          {allowedTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const label =
              role === 'Candidate' && tab.id === 'exams'
                ? 'Assigned Exams'
                : role === 'Candidate' && tab.id === 'credentials'
                ? 'My Certificates'
                : tab.label;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                  isActive ? tab.activeClass : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
          {error}
        </div>
      )}

      {isLoading && exams.length === 0 && papers.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <div key={i} className="soc-skeleton h-44" />)}
        </div>
      ) : (
        <>
          {activeTab === 'vault' && canSeeVault && (
            <QuestionPaperVault papers={papers} onPaperAccessed={loadExamData} />
          )}

          {activeTab === 'exams' && (
            <ExamList
              exams={exams}
              onTakeExam={allowedTabs.some((t) => t.id === 'terminal') ? handleLaunchTerminal : undefined}
              onRefresh={loadExamData}
            />
          )}

          {activeTab === 'terminal' && allowedTabs.some((t) => t.id === 'terminal') && (
            <CandidateExamTerminal
              initialExamId={selectedExamId}
              onVerifyBlockchain={onVerifyBlockchain}
            />
          )}

          {activeTab === 'credentials' && allowedTabs.some((t) => t.id === 'credentials') && (
            <CandidateCredentialsTable onVerifyOnChain={onVerifyBlockchain} />
          )}

          {activeTab === 'proctor' && allowedTabs.some((t) => t.id === 'proctor') && (
            <LiveProctoringGrid />
          )}
        </>
      )}
    </div>
  );
};

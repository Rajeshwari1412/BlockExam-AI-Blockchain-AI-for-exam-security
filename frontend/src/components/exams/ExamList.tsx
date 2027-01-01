import React, { useState } from 'react';
import { Award, Clock, FileSpreadsheet, Laptop, Plus, ShieldCheck, UserPlus, X } from 'lucide-react';
import { Examination, User } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { CreateExamModal } from './CreateExamModal';

interface ExamListProps {
  exams: Examination[];
  onTakeExam?: (examId: string) => void;
  onRefresh?: () => void;
}

export const ExamList: React.FC<ExamListProps> = ({ exams, onTakeExam, onRefresh }) => {
  const { user } = useAuth();
  const role = user?.role || 'Candidate';

  const canCreateExam =
    role === 'Super Admin' || role === 'Exam Admin' || role === 'Question Paper Manager';
  const canAssignCandidates = role === 'Super Admin' || role === 'Exam Admin';

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [assignExam, setAssignExam] = useState<Examination | null>(null);
  const [allCandidates, setAllCandidates] = useState<User[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [assignNotice, setAssignNotice] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);

  const openAssignModal = async (exam: Examination) => {
    setAssignExam(exam);
    setAssignNotice('');
    setAssignError('');
    try {
      const [users, existing] = await Promise.all([
        api.getUsers(),
        api.getExamCandidates(exam.id),
      ]);
      const cands = users.filter((u) => u.role === 'Candidate');
      setAllCandidates(cands);
      setSelectedUserIds(existing.map((e: any) => e.user_id));
    } catch (err: any) {
      setAssignError(err?.response?.data?.detail || 'Failed to load candidates.');
    }
  };

  const handleAssignSubmit = async () => {
    if (!assignExam) return;
    setAssignSaving(true);
    setAssignError('');
    try {
      const res = await api.assignCandidatesToExam(assignExam.id, selectedUserIds);
      setAssignNotice(`Assigned ${res.assigned.length} new candidate(s) (${res.skipped.length} already assigned).`);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setAssignError(err?.response?.data?.detail || 'Failed to assign candidates.');
    } finally {
      setAssignSaving(false);
    }
  };

  const toggleCandidate = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  return (
    <div className="glass-panel rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-blue-400" />
            <span>
              {role === 'Candidate'
                ? 'Your Assigned Examinations'
                : 'Examination Schedules & Blockchain Seals'}
            </span>
          </h3>
          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
            {role === 'Candidate'
              ? 'Read the instructions carefully before starting an assigned exam.'
              : 'Cryptographically anchored under AuditLedger smart contract auditing'}
          </p>
        </div>

        {canCreateExam && (
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-semibold text-xs shadow-md transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>
              {role === 'Question Paper Manager'
                ? 'Create Exam & Sealed Paper'
                : 'Create & Schedule Exam'}
            </span>
          </button>
        )}
      </div>

      {exams.length === 0 ? (
        <div className="py-12 text-center text-slate-400 border border-dashed border-slate-800 rounded-xl">
          <FileSpreadsheet className="h-10 w-10 mx-auto text-slate-600 mb-2" />
          <div className="text-sm font-semibold text-slate-300">
            {role === 'Candidate' ? 'No examinations assigned yet' : 'No examinations found'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {role === 'Candidate'
              ? 'Ask your Exam Admin to assign you to an upcoming examination.'
              : 'Create a new examination schedule to get started.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {exams.map((exam) => (
            <div
              key={exam.id}
              className="p-5 rounded-xl bg-[#070d1f]/90 border border-slate-800 hover:border-blue-500/40 transition-all flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-blue-400 font-mono">{exam.exam_code}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3 text-emerald-400" />
                    <span>{exam.status}</span>
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-100 leading-snug">{exam.title}</h4>
                <p className="text-xs text-slate-400 font-medium mt-1">{exam.subject}</p>
                {role === 'Candidate' && (
                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                    Instructions: Stay inside the exam window (tab switches are logged), answer all questions, and submit before time expires.
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-800/60 space-y-2.5">
                <div className="grid grid-cols-2 gap-2 text-xs font-mono text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    <span>{exam.duration_minutes} min</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-slate-500" />
                    <span>{exam.total_marks} Marks</span>
                  </div>
                  <div className="text-[11px]">
                    Passing: <strong className="text-slate-200">{exam.passing_marks}</strong>
                  </div>
                  <div className="text-[11px]">
                    Questions: <strong className="text-blue-400">{exam.question_count ?? 0}</strong>
                  </div>
                </div>

                {role !== 'Candidate' && (
                  <div className="text-[11px] font-mono text-slate-500">
                    Assigned candidates: <strong className="text-slate-200">{exam.candidate_count ?? 0}</strong>
                  </div>
                )}

                {canAssignCandidates && (
                  <button
                    onClick={() => openAssignModal(exam)}
                    className="w-full py-2 px-3 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Assign Candidates</span>
                  </button>
                )}

                {onTakeExam && (
                  <button
                    onClick={() => onTakeExam(exam.id)}
                    className="w-full py-2 px-3 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 font-mono text-xs font-bold flex items-center justify-center gap-1.5 transition-all"
                  >
                    <Laptop className="h-3.5 w-3.5" />
                    <span>Start Examination</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {canCreateExam && (
        <CreateExamModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onExamCreated={() => {
            if (onRefresh) onRefresh();
          }}
        />
      )}

      {assignExam && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-md border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Assign Candidates</h3>
                <p className="text-[11px] font-mono text-blue-300">{assignExam.exam_code}</p>
              </div>
              <button onClick={() => setAssignExam(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {assignError && <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">{assignError}</div>}
            {assignNotice && <div className="p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200">{assignNotice}</div>}

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {allCandidates.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 cursor-pointer hover:border-blue-500/40"
                >
                  <input
                    type="checkbox"
                    checked={selectedUserIds.includes(c.id)}
                    onChange={() => toggleCandidate(c.id)}
                    className="accent-blue-500"
                  />
                  <div>
                    <div className="text-xs font-semibold text-white">{c.full_name}</div>
                    <div className="text-[11px] font-mono text-slate-400">{c.email}</div>
                  </div>
                </label>
              ))}
              {allCandidates.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4">No candidate accounts found.</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button onClick={() => setAssignExam(null)} className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-200">
                Close
              </button>
              <button
                onClick={handleAssignSubmit}
                disabled={assignSaving}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
              >
                {assignSaving ? 'Saving…' : 'Save Assignments'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

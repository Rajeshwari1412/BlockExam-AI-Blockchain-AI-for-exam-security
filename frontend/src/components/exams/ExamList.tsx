import React, { useState } from 'react';
import { Award, CalendarClock, Clock, FileSpreadsheet, Laptop, Plus, ShieldCheck, UserPlus, X } from 'lucide-react';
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

  const canCreateBundledPaper =
    role === 'Super Admin' || role === 'Question Paper Manager';
  const canScheduleExam = role === 'Super Admin' || role === 'Exam Admin';
  const canAssignCandidates = role === 'Super Admin' || role === 'Exam Admin';

  const toLocalInput = (d: Date | string) => {
    const dt = typeof d === 'string' ? new Date(d) : d;
    if (Number.isNaN(dt.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };

  const formatWindow = (startIso: string, endIso: string) => {
    const s = new Date(startIso);
    const e = new Date(endIso);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 'Schedule not set';
    const dateOpts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };
    const timeOpts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
    const sameDay = s.toDateString() === e.toDateString();
    return sameDay
      ? `${s.toLocaleDateString(undefined, dateOpts)} · ${s.toLocaleTimeString(undefined, timeOpts)} – ${e.toLocaleTimeString(undefined, timeOpts)}`
      : `${s.toLocaleDateString(undefined, dateOpts)} ${s.toLocaleTimeString(undefined, timeOpts)} → ${e.toLocaleDateString(undefined, dateOpts)} ${e.toLocaleTimeString(undefined, timeOpts)}`;
  };

  const defaultStart = new Date(Date.now() + 60 * 60000);
  const defaultEnd = new Date(defaultStart.getTime() + 120 * 60000);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleForm, setScheduleForm] = useState({
    exam_code: '',
    title: '',
    subject: '',
    start_time: toLocalInput(defaultStart),
    end_time: toLocalInput(defaultEnd),
    duration_minutes: 120,
    total_marks: 100,
    passing_marks: 40,
    status: 'SCHEDULED',
  });

  const [editScheduleExam, setEditScheduleExam] = useState<Examination | null>(null);
  const [editScheduleForm, setEditScheduleForm] = useState({
    start_time: '',
    end_time: '',
    duration_minutes: 120,
    passing_marks: 40,
    status: 'SCHEDULED',
  });
  const [editScheduleSaving, setEditScheduleSaving] = useState(false);
  const [editScheduleError, setEditScheduleError] = useState('');

  const [assignExam, setAssignExam] = useState<Examination | null>(null);
  const [allCandidates, setAllCandidates] = useState<User[]>([]);
  const [initialAssignedIds, setInitialAssignedIds] = useState<string[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [assignNotice, setAssignNotice] = useState('');
  const [assignError, setAssignError] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleSaving(true);
    setScheduleError('');
    try {
      const start = new Date(scheduleForm.start_time);
      const end = new Date(scheduleForm.end_time);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        setScheduleError('Please choose valid start and end date/time values.');
        return;
      }
      if (end <= start) {
        setScheduleError('End date/time must be after start date/time.');
        return;
      }
      await api.createExamSchedule({
        exam_code: scheduleForm.exam_code.trim(),
        title: scheduleForm.title.trim(),
        subject: scheduleForm.subject.trim(),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        duration_minutes: Number(scheduleForm.duration_minutes) || 120,
        total_marks: Number(scheduleForm.total_marks) || 100,
        passing_marks: Number(scheduleForm.passing_marks) || 40,
        status: scheduleForm.status,
      });
      setIsScheduleModalOpen(false);
      const nextStart = new Date(Date.now() + 60 * 60000);
      const nextEnd = new Date(nextStart.getTime() + 120 * 60000);
      setScheduleForm({
        exam_code: '',
        title: '',
        subject: '',
        start_time: toLocalInput(nextStart),
        end_time: toLocalInput(nextEnd),
        duration_minutes: 120,
        total_marks: 100,
        passing_marks: 40,
        status: 'SCHEDULED',
      });
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setScheduleError(err?.response?.data?.detail || 'Failed to schedule exam.');
    } finally {
      setScheduleSaving(false);
    }
  };

  const openEditSchedule = (exam: Examination) => {
    setEditScheduleExam(exam);
    setEditScheduleError('');
    setEditScheduleForm({
      start_time: toLocalInput(exam.start_time),
      end_time: toLocalInput(exam.end_time),
      duration_minutes: exam.duration_minutes,
      passing_marks: exam.passing_marks,
      status: exam.status,
    });
  };

  const handleSaveEditSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editScheduleExam) return;
    setEditScheduleSaving(true);
    setEditScheduleError('');
    try {
      const start = new Date(editScheduleForm.start_time);
      const end = new Date(editScheduleForm.end_time);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        setEditScheduleError('Please choose valid start and end date/time values.');
        return;
      }
      if (end <= start) {
        setEditScheduleError('End date/time must be after start date/time.');
        return;
      }
      await api.updateExamSchedule(editScheduleExam.id, {
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        duration_minutes: Number(editScheduleForm.duration_minutes) || 120,
        passing_marks: Number(editScheduleForm.passing_marks) || 40,
        status: editScheduleForm.status,
      });
      setEditScheduleExam(null);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setEditScheduleError(err?.response?.data?.detail || 'Failed to update schedule.');
    } finally {
      setEditScheduleSaving(false);
    }
  };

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
      const existingIds = existing.map((e: any) => e.user_id);
      setAllCandidates(cands);
      setInitialAssignedIds(existingIds);
      setSelectedUserIds(existingIds);
    } catch (err: any) {
      setAssignError(err?.response?.data?.detail || 'Failed to load candidates.');
    }
  };

  const handleAssignSubmit = async () => {
    if (!assignExam) return;
    setAssignSaving(true);
    setAssignError('');
    setAssignNotice('');
    try {
      const toAdd = selectedUserIds.filter((id) => !initialAssignedIds.includes(id));
      const toRemove = initialAssignedIds.filter((id) => !selectedUserIds.includes(id));
      let addedCount = 0;
      let removedCount = 0;
      if (toAdd.length > 0) {
        const res = await api.assignCandidatesToExam(assignExam.id, toAdd);
        addedCount = res.assigned.length;
      }
      for (const uid of toRemove) {
        await api.unassignCandidateFromExam(assignExam.id, uid);
        removedCount += 1;
      }
      setInitialAssignedIds(selectedUserIds);
      setAssignNotice(`Saved: ${addedCount} assigned, ${removedCount} unassigned.`);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      setAssignError(err?.response?.data?.detail || 'Failed to update candidate assignments.');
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

        <div className="flex items-center gap-2 flex-wrap">
          {canScheduleExam && (
            <button
              onClick={() => { setScheduleError(''); setIsScheduleModalOpen(true); }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-md transition-all"
            >
              <CalendarClock className="h-4 w-4" />
              <span>Schedule Exam</span>
            </button>
          )}
          {canCreateBundledPaper && (
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-semibold text-xs shadow-md transition-all"
            >
              <Plus className="h-4 w-4" />
              <span>Create Exam &amp; Sealed Paper</span>
            </button>
          )}
        </div>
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
                <div className="text-[10.5px] font-mono text-cyan-300/90 flex items-center gap-1.5">
                  <CalendarClock className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span className="truncate">{formatWindow(exam.start_time, exam.end_time)}</span>
                </div>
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

                {canScheduleExam && (
                  <button
                    onClick={() => openEditSchedule(exam)}
                    className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all"
                  >
                    <CalendarClock className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Edit Schedule</span>
                  </button>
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

      {canCreateBundledPaper && (
        <CreateExamModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onExamCreated={() => {
            if (onRefresh) onRefresh();
          }}
        />
      )}

      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-md border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Schedule New Exam (Metadata Only)</h3>
                <p className="text-[11px] text-slate-400">Questions &amp; sealed papers are added by the Question Paper Manager.</p>
              </div>
              <button onClick={() => setIsScheduleModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            {scheduleError && <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">{scheduleError}</div>}
            <form onSubmit={handleCreateSchedule} className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Exam Code</label>
                <input
                  required
                  placeholder="e.g. EXAM-2026-SE101"
                  value={scheduleForm.exam_code}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, exam_code: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Title</label>
                <input
                  required
                  placeholder="e.g. Software Engineering Final"
                  value={scheduleForm.title}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Subject</label>
                <input
                  required
                  placeholder="e.g. Computer Science"
                  value={scheduleForm.subject}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, subject: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Start Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduleForm.start_time}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, start_time: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">End Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduleForm.end_time}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, end_time: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Duration (m)</label>
                  <input
                    type="number"
                    min={15}
                    value={scheduleForm.duration_minutes}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, duration_minutes: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Total Marks</label>
                  <input
                    type="number"
                    min={10}
                    value={scheduleForm.total_marks}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, total_marks: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Pass Marks</label>
                  <input
                    type="number"
                    min={1}
                    value={scheduleForm.passing_marks}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, passing_marks: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Status</label>
                <select
                  value={scheduleForm.status}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="SCHEDULED">SCHEDULED</option>
                  <option value="ONGOING">ONGOING</option>
                  <option value="COMPLETED">COMPLETED</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsScheduleModalOpen(false)} className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-200">
                  Cancel
                </button>
                <button type="submit" disabled={scheduleSaving} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white">
                  {scheduleSaving ? 'Scheduling…' : 'Schedule Exam'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editScheduleExam && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-sm border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Edit Schedule</h3>
                <p className="text-[11px] font-mono text-blue-300">{editScheduleExam.exam_code}</p>
              </div>
              <button onClick={() => setEditScheduleExam(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            {editScheduleError && <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">{editScheduleError}</div>}
            <form onSubmit={handleSaveEditSchedule} className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Start Date &amp; Time</label>
                <input
                  type="datetime-local"
                  required
                  value={editScheduleForm.start_time}
                  onChange={(e) => setEditScheduleForm({ ...editScheduleForm, start_time: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">End Date &amp; Time</label>
                <input
                  type="datetime-local"
                  required
                  value={editScheduleForm.end_time}
                  onChange={(e) => setEditScheduleForm({ ...editScheduleForm, end_time: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min={15}
                    value={editScheduleForm.duration_minutes}
                    onChange={(e) => setEditScheduleForm({ ...editScheduleForm, duration_minutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Passing Marks</label>
                  <input
                    type="number"
                    min={1}
                    value={editScheduleForm.passing_marks}
                    onChange={(e) => setEditScheduleForm({ ...editScheduleForm, passing_marks: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Status</label>
                <select
                  value={editScheduleForm.status}
                  onChange={(e) => setEditScheduleForm({ ...editScheduleForm, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="SCHEDULED">SCHEDULED</option>
                  <option value="ONGOING">ONGOING</option>
                  <option value="COMPLETED">COMPLETED</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditScheduleExam(null)} className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-200">
                  Cancel
                </button>
                <button type="submit" disabled={editScheduleSaving} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white">
                  {editScheduleSaving ? 'Saving…' : 'Save Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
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

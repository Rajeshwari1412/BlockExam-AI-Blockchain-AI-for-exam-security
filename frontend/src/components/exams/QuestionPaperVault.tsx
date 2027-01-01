import React, { useEffect, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  History,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Examination, QuestionPaper } from '../../types';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

interface QuestionPaperVaultProps {
  papers: QuestionPaper[];
  onPaperAccessed: () => void;
}

export const QuestionPaperVault: React.FC<QuestionPaperVaultProps> = ({ papers, onPaperAccessed }) => {
  const { user } = useAuth();
  const role = user?.role || 'Candidate';
  const canManagePapers = role === 'Super Admin' || role === 'Question Paper Manager';
  const canViewHistory =
    role === 'Super Admin' || role === 'Question Paper Manager' || role === 'Security Analyst';

  const [accessingId, setAccessingId] = useState<string | null>(null);
  const [sealingId, setSealingId] = useState<string | null>(null);
  const [accessResult, setAccessResult] = useState<any>(null);
  const [previewData, setPreviewData] = useState<{
    action: 'VIEW' | 'DOWNLOAD';
    paper_code: string;
    status: string;
    watermark: string;
    decrypted_content: string;
    message: string;
  } | null>(null);
  const [historyPaper, setHistoryPaper] = useState<QuestionPaper | null>(null);
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [exams, setExams] = useState<Examination[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [paperForm, setPaperForm] = useState({
    exam_id: '',
    paper_code: '',
    watermark_tag: 'CONFIDENTIAL-EXAM-VAULT',
    max_allowed_downloads: 3,
  });

  const [questionPaper, setQuestionPaper] = useState<QuestionPaper | null>(null);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [qForm, setQForm] = useState({
    question_text: '',
    options_text: 'Option A\nOption B\nOption C\nOption D',
    correct_answer: 'Option A',
    marks: 5,
    difficulty: 'MEDIUM',
  });

  useEffect(() => {
    if (!canManagePapers) return;
    api.getExams().then((list) => {
      setExams(list);
      if (list.length > 0) {
        setPaperForm((prev) => ({
          ...prev,
          exam_id: prev.exam_id || list[0].id,
        }));
      }
    }).catch((err) => {
      setAccessResult({
        success: false,
        message: err?.response?.data?.detail || 'Failed to load examinations list for linking.',
      });
    });
  }, [canManagePapers]);

  const handleCreatePaper = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await api.createQuestionPaper({
        exam_id: paperForm.exam_id,
        paper_code: paperForm.paper_code.trim(),
        watermark_tag: paperForm.watermark_tag.trim(),
        max_allowed_downloads: Number(paperForm.max_allowed_downloads) || 3,
      });
      setAccessResult({
        success: true,
        message: `Draft paper ${created.paper_code} created. Attach questions, then click Seal Hash to anchor it.`,
        watermark: created.watermark_tag,
      });
      setCreateOpen(false);
      setPaperForm((prev) => ({ ...prev, paper_code: '' }));
      onPaperAccessed();
    } catch (err: any) {
      setAccessResult({
        success: false,
        message: err.response?.data?.detail || 'Failed to create question paper.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionPaper) return;
    setSavingQuestion(true);
    try {
      const options = qForm.options_text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.addQuestionToExam(questionPaper.exam_id, {
        exam_id: questionPaper.exam_id,
        question_text: qForm.question_text.trim(),
        question_type: 'MCQ',
        options_json: JSON.stringify(options),
        correct_answer: qForm.correct_answer.trim(),
        marks: Number(qForm.marks) || 5,
        difficulty: qForm.difficulty,
      });
      setAccessResult({
        success: true,
        message: `Question added to ${questionPaper.paper_code}. Click Seal Hash to update the anchored hash.`,
      });
      setQuestionPaper(null);
      setQForm({
        question_text: '',
        options_text: 'Option A\nOption B\nOption C\nOption D',
        correct_answer: 'Option A',
        marks: 5,
        difficulty: 'MEDIUM',
      });
      onPaperAccessed();
    } catch (err: any) {
      setAccessResult({
        success: false,
        message: err.response?.data?.detail || 'Failed to add question.',
      });
    } finally {
      setSavingQuestion(false);
    }
  };

  const triggerFileDownload = (data: {
    paper_code: string;
    status: string;
    watermark: string;
    decrypted_content: string;
  }) => {
    const fileText = [
      '============================================================',
      'EXAMSENTINEL AI — CONFIDENTIAL QUESTION PAPER',
      '============================================================',
      `Paper Code : ${data.paper_code}`,
      `Status     : ${data.status}`,
      `Watermark  : ${data.watermark}`,
      '------------------------------------------------------------',
      '',
      data.decrypted_content || 'No questions attached to this paper yet.',
      '',
      '------------------------------------------------------------',
      'Audited and watermarked by ExamSentinel AI.',
    ].join('\n');

    const blob = new Blob([fileText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${data.paper_code}-watermarked.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleAccess = async (paperId: string, action: 'VIEW' | 'DOWNLOAD') => {
    setAccessingId(paperId);
    try {
      const res = await api.accessQuestionPaper(paperId, action);
      setAccessResult(res);
      const nextPreview = {
        action,
        paper_code: res.paper_code,
        status: res.status,
        watermark: res.watermark || '',
        decrypted_content: res.decrypted_content || 'No questions attached to this paper yet.',
        message: res.message || '',
      };
      setPreviewData(nextPreview);
      if (action === 'DOWNLOAD') {
        triggerFileDownload(nextPreview);
      }
      onPaperAccessed();
    } catch (err: any) {
      setAccessResult({
        success: false,
        message: err.response?.data?.detail || 'Access blocked by security policy.',
      });
    } finally {
      setAccessingId(null);
    }
  };

  const handleSeal = async (paperId: string) => {
    if (!window.confirm('Seal this question paper and anchor its SHA-256 hash onto the blockchain ledger?')) return;
    setSealingId(paperId);
    try {
      const res = await api.sealQuestionPaper(paperId);
      setAccessResult({
        success: true,
        message: `Paper ${res.paper_code} sealed! TX: ${res.blockchain_tx_hash?.slice(0, 18)}… (Block #${res.block_number})`,
        watermark: `SEAL_HASH: ${res.encryption_hash?.slice(0, 18)}…`,
      });
      onPaperAccessed();
    } catch (err: any) {
      setAccessResult({
        success: false,
        message: err.response?.data?.detail || 'Failed to seal question paper.',
      });
    } finally {
      setSealingId(null);
    }
  };

  const openHistory = async (paper: QuestionPaper) => {
    setHistoryPaper(paper);
    setHistoryLoading(true);
    try {
      const rows = await api.getQuestionPaperAccessHistory(paper.id);
      setHistoryRows(rows);
    } catch (err: any) {
      setHistoryRows([]);
      setAccessResult({
        success: false,
        message: err.response?.data?.detail || 'Failed to load access history.',
      });
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 font-bold text-base">
            <Lock className="h-5 w-5" />
            <h2>Confidential Question Paper Cryptographic Vault</h2>
          </div>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            {canManagePapers
              ? 'Full management: create papers, add questions, seal hashes on blockchain, download encrypted copies, and inspect access logs.'
              : 'Read-only audited view — download and sealing are restricted to Question Paper Managers.'}
          </p>
        </div>
        {canManagePapers && (
          <button
            onClick={() => setCreateOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Question Paper</span>
          </button>
        )}
      </div>

      {accessResult && (
        <div
          className={`p-4 rounded-xl border text-xs font-mono space-y-2.5 ${
            accessResult.success
              ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/50 text-rose-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {accessResult.success ? <ShieldCheck className="h-4 w-4 shrink-0" /> : <ShieldAlert className="h-4 w-4 shrink-0" />}
              <span>{accessResult.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {accessResult.watermark && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 truncate max-w-[260px]">
                  {accessResult.watermark}
                </span>
              )}
              <button
                onClick={() => setAccessResult(null)}
                className="text-slate-400 hover:text-white shrink-0"
                title="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {accessResult.decrypted_content && (
            <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3 text-slate-200 space-y-1">
              <div className="flex items-center gap-1.5 text-[10.5px] text-indigo-300 uppercase tracking-wide">
                <FileText className="h-3.5 w-3.5" />
                <span>Paper Contents ({accessResult.paper_code})</span>
              </div>
              <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-200 font-mono">
                {accessResult.decrypted_content}
              </pre>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {papers.map((qp) => {
          const isLocked = qp.status === 'COMPROMISED_LOCK';
          return (
            <div
              key={qp.id}
              className={`p-4 rounded-xl border flex flex-col justify-between space-y-4 transition-all ${
                isLocked
                  ? 'bg-rose-950/20 border-rose-800/60 shadow-lg shadow-rose-950/30'
                  : 'bg-[#070d1f]/90 border-slate-800 hover:border-indigo-500/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-200 font-mono">{qp.paper_code}</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      isLocked
                        ? 'bg-rose-950 text-rose-400 border-rose-800'
                        : 'bg-indigo-950 text-indigo-300 border-indigo-800'
                    }`}
                  >
                    {qp.status}
                  </span>
                </div>

                <div className="space-y-1 text-[11px] font-mono text-slate-400">
                  <div className="truncate">
                    Hash: <span className="text-indigo-400">{qp.encryption_hash?.slice(0, 20)}…</span>
                  </div>
                  <div className="truncate">
                    Watermark: <span className="text-slate-300">{qp.watermark_tag}</span>
                  </div>
                  <div>
                    Downloads: <span className="text-cyan-400 font-bold">{qp.download_count}</span> / {qp.max_allowed_downloads} max
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800/60">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleAccess(qp.id, 'VIEW')}
                    disabled={accessingId === qp.id || isLocked}
                    className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-mono font-medium flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Eye className="h-3.5 w-3.5 text-cyan-400" />
                    <span>View</span>
                  </button>
                  {canManagePapers && (
                    <button
                      onClick={() => handleAccess(qp.id, 'DOWNLOAD')}
                      disabled={accessingId === qp.id || isLocked}
                      className="flex-1 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-mono font-medium flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                  )}
                </div>

                {(canManagePapers || canViewHistory) && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {canManagePapers && (
                      <button
                        onClick={() => setQuestionPaper(qp)}
                        disabled={isLocked}
                        className="flex-1 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 text-[11px] font-mono font-semibold flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Q</span>
                      </button>
                    )}
                    {canManagePapers && (
                      <button
                        onClick={() => handleSeal(qp.id)}
                        disabled={sealingId === qp.id || isLocked}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono font-semibold flex items-center justify-center gap-1 disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{sealingId === qp.id ? 'Sealing…' : 'Seal Hash'}</span>
                      </button>
                    )}
                    {canViewHistory && (
                      <button
                        onClick={() => openHistory(qp)}
                        className="flex-1 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-mono flex items-center justify-center gap-1"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>History</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {historyPaper && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-2xl border border-slate-700 p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Access History</h3>
                <p className="text-[11px] font-mono text-indigo-300">{historyPaper.paper_code}</p>
              </div>
              <button onClick={() => setHistoryPaper(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {historyLoading ? (
              <div className="soc-skeleton h-28" />
            ) : historyRows.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">No audited access events recorded for this paper yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <tr>
                      <th className="pb-2 pr-3">Event</th>
                      <th className="pb-2 pr-3">User</th>
                      <th className="pb-2 pr-3">IP</th>
                      <th className="pb-2 pr-3">Severity</th>
                      <th className="pb-2">Anchored</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {historyRows.map((row) => (
                      <tr key={row.event_uuid}>
                        <td className="py-2 pr-3 text-blue-300">{row.event_type}</td>
                        <td className="py-2 pr-3 font-sans text-slate-200">{row.user_name} ({row.user_email})</td>
                        <td className="py-2 pr-3 text-slate-400">{row.ip_address}</td>
                        <td className="py-2 pr-3 text-amber-300">{row.severity}</td>
                        <td className="py-2 text-emerald-300">{row.is_blockchain_anchored ? 'YES' : 'NO'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-md border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">Create Draft Question Paper</h3>
              <button onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePaper} className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Linked Examination</label>
                <select
                  required
                  value={paperForm.exam_id}
                  onChange={(e) => setPaperForm({ ...paperForm, exam_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {exams.length === 0 && <option value="">No exams found</option>}
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.exam_code} — {ex.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Paper Code</label>
                <input
                  required
                  placeholder="e.g. QP-2026-AI301-SET2"
                  value={paperForm.paper_code}
                  onChange={(e) => setPaperForm({ ...paperForm, paper_code: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Watermark Tag</label>
                  <input
                    required
                    value={paperForm.watermark_tag}
                    onChange={(e) => setPaperForm({ ...paperForm, watermark_tag: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Max DL</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={paperForm.max_allowed_downloads}
                    onChange={(e) => setPaperForm({ ...paperForm, max_allowed_downloads: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !paperForm.exam_id}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {creating ? 'Creating…' : 'Create Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {questionPaper && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-lg border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Add Question to Paper</h3>
                <p className="text-[11px] font-mono text-indigo-300">{questionPaper.paper_code}</p>
              </div>
              <button onClick={() => setQuestionPaper(null)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddQuestion} className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Question Text</label>
                <textarea
                  required
                  rows={3}
                  value={qForm.question_text}
                  onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })}
                  placeholder="Enter the examination question…"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Options (one per line)</label>
                <textarea
                  required
                  rows={4}
                  value={qForm.options_text}
                  onChange={(e) => setQForm({ ...qForm, options_text: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white font-mono"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="block text-[11px] text-slate-400 mb-1">Correct Answer</label>
                  <input
                    required
                    value={qForm.correct_answer}
                    onChange={(e) => setQForm({ ...qForm, correct_answer: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Marks</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={qForm.marks}
                    onChange={(e) => setQForm({ ...qForm, marks: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Difficulty</label>
                  <select
                    value={qForm.difficulty}
                    onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  >
                    <option value="EASY">EASY</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HARD">HARD</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQuestionPaper(null)}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuestion}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {savingQuestion ? 'Saving…' : 'Save Question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-2xl border border-indigo-500/40 p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <FileText className="h-4 w-4 text-indigo-400" />
                  <h3 className="text-sm font-bold text-white">Paper Contents — {previewData.paper_code}</h3>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                      previewData.action === 'DOWNLOAD'
                        ? 'bg-indigo-950 text-indigo-300 border-indigo-600/60'
                        : 'bg-cyan-950 text-cyan-300 border-cyan-600/60'
                    }`}
                  >
                    {previewData.action}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-300 mt-1">{previewData.message}</p>
              </div>
              <button
                onClick={() => setPreviewData(null)}
                className="text-slate-400 hover:text-white shrink-0"
                title="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-950/90 border border-slate-800 p-4">
              <pre className="whitespace-pre-wrap text-xs leading-relaxed text-slate-100 font-mono">
                {previewData.decrypted_content}
              </pre>
            </div>

            {previewData.watermark && (
              <div className="rounded-lg bg-amber-950/30 border border-amber-500/35 px-3 py-2 text-[10.5px] font-mono text-amber-200 break-all">
                Watermark: {previewData.watermark}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              {previewData.action === 'DOWNLOAD' && (
                <button
                  onClick={() => triggerFileDownload(previewData)}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save File (.txt)</span>
                </button>
              )}
              <button
                onClick={() => setPreviewData(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

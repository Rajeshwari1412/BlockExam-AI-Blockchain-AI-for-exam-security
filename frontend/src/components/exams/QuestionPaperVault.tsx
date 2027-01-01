import React, { useState } from 'react';
import {
  Download,
  Eye,
  History,
  Lock,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { QuestionPaper } from '../../types';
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
  const [historyPaper, setHistoryPaper] = useState<QuestionPaper | null>(null);
  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const handleAccess = async (paperId: string, action: 'VIEW' | 'DOWNLOAD') => {
    setAccessingId(paperId);
    try {
      const res = await api.accessQuestionPaper(paperId, action);
      setAccessResult(res);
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
              ? 'Full management: seal papers on blockchain, download encrypted copies, and inspect access logs.'
              : 'Read-only audited view — download and sealing are restricted to Question Paper Managers.'}
          </p>
        </div>
      </div>

      {accessResult && (
        <div
          className={`p-4 rounded-xl border text-xs font-mono flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            accessResult.success
              ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/40 border-rose-500/50 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {accessResult.success ? <ShieldCheck className="h-4 w-4 shrink-0" /> : <ShieldAlert className="h-4 w-4 shrink-0" />}
            <span>{accessResult.message}</span>
          </div>
          {accessResult.watermark && (
            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-700 truncate">
              {accessResult.watermark}
            </span>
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
                  <div className="flex items-center gap-2">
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
    </div>
  );
};

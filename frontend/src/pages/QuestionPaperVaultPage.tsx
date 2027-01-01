import React, { useEffect, useState } from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { QuestionPaper } from '../types';
import { QuestionPaperVault } from '../components/exams/QuestionPaperVault';

export const QuestionPaperVaultPage: React.FC = () => {
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getQuestionPaperVault();
      setPapers(data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load question paper vault.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6 soc-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Lock className="h-5 w-5 text-indigo-400" />
            <span>Question Paper Vault</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Track encrypted hashes, watermarks, download limits, and audited paper access events.
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Vault</span>
        </button>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">{error}</div>}

      {loading && papers.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="soc-skeleton h-40" />
          <div className="soc-skeleton h-40" />
        </div>
      ) : (
        <QuestionPaperVault papers={papers} onPaperAccessed={load} />
      )}
    </div>
  );
};

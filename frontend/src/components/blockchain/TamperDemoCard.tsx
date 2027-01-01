import React, { useState } from 'react';
import { AlertTriangle, Flame, ShieldAlert, CheckCircle2, RotateCcw } from 'lucide-react';
import { api } from '../../services/api';
import { BlockchainRecord } from '../../types';

interface TamperDemoCardProps {
  records: BlockchainRecord[];
  onTampered: (eventUuid: string) => void;
}

export const TamperDemoCard: React.FC<TamperDemoCardProps> = ({ records, onTampered }) => {
  // Only ActivityEvent records (EVT-*) have mutable SQL payload rows for the tamper lab
  const activityRecords = records.filter((r) => r.event_uuid.startsWith('EVT-'));
  const [selectedUuid, setSelectedUuid] = useState<string>('');
  const [tamperResponse, setTamperResponse] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleSimulateTamper = async () => {
    const uuidToTamper = selectedUuid || activityRecords[0]?.event_uuid;
    if (!uuidToTamper) return;
    setIsLoading(true);
    setErrorMsg('');
    setTamperResponse(null);
    try {
      const res = await api.simulateDatabaseTamper(uuidToTamper);
      setTamperResponse(res);
      onTampered(uuidToTamper);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.detail ||
          'Failed to run tamper simulation (restricted to Super Admin, Security Analyst, and Exam Admin).'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-gradient-to-br from-rose-950/40 via-slate-900 to-amber-950/30 border border-rose-800/40 backdrop-blur-md shadow-2xl space-y-4 overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <h3>Insider Threat Database Tamper Testbench</h3>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-mono text-[10px] border border-rose-500/40 shrink-0">
          VULNERABILITY LAB
        </span>
      </div>

      <p className="text-xs text-slate-300">
        Simulate an insider (e.g. a rogue database admin) maliciously altering an activity audit log entry directly in the database.
        The blockchain audit ledger will mathematically detect the discrepancy and flag it immediately.
      </p>

      <div className="flex flex-col md:flex-row gap-3">
        <select
          value={selectedUuid}
          onChange={(e) => setSelectedUuid(e.target.value)}
          className="flex-1 min-w-0 p-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-200 font-mono text-xs focus:outline-none focus:border-rose-500"
        >
          <option value="">
            {activityRecords.length > 0
              ? '-- Select Activity Event UUID (EVT-…) to Tamper --'
              : 'No tamperable activity events (EVT-…) found yet'}
          </option>
          {activityRecords.map((r) => (
            <option key={r.id} value={r.event_uuid}>
              {r.event_uuid} ({r.event_type}) - Block #{r.block_number}
            </option>
          ))}
        </select>

        <button
          onClick={handleSimulateTamper}
          disabled={isLoading || activityRecords.length === 0}
          className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs font-mono flex items-center justify-center gap-2 shadow-lg shadow-rose-950 shrink-0 whitespace-nowrap"
        >
          <Flame className="h-4 w-4 shrink-0" />
          <span>{isLoading ? 'Injecting Tamper…' : 'Simulate Database Tamper'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/60 text-rose-200 font-mono text-xs">
          {errorMsg}
        </div>
      )}

      {tamperResponse && (
        <div className="p-4 rounded-xl bg-slate-950/90 border border-rose-600/70 font-mono text-xs space-y-2">
          <div className="flex items-center gap-2 text-rose-400 font-bold">
            <ShieldAlert className="h-4 w-4" />
            <span>Tamper Injected & Proven by Smart Contract</span>
          </div>
          <p className="text-slate-300 text-[11px]">
            The row payload in database was altered to rogue admin values. Blockchain verification immediately caught:
          </p>
          <div className="p-2.5 rounded bg-rose-950/40 border border-rose-800 text-rose-200 text-[11px] break-all">
            {tamperResponse.verification_result?.discrepancy_details}
          </div>
        </div>
      )}
    </div>
  );
};

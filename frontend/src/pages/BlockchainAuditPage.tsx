import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { BlockchainRecord } from '../types';
import { BlockchainVerifier } from '../components/blockchain/BlockchainVerifier';
import { BlockExplorerTable } from '../components/blockchain/BlockExplorerTable';
import { TamperDemoCard } from '../components/blockchain/TamperDemoCard';
import { Boxes, ShieldCheck, RefreshCw } from 'lucide-react';

interface BlockchainAuditPageProps {
  initialEventUuid?: string;
}

export const BlockchainAuditPage: React.FC<BlockchainAuditPageProps> = ({ initialEventUuid = '' }) => {
  const [records, setRecords] = useState<BlockchainRecord[]>([]);
  const [selectedUuid, setSelectedUuid] = useState<string>(initialEventUuid);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadRecords = async () => {
    setIsLoading(true);
    try {
      const data = await api.getBlockchainRecords();
      setRecords(data);
    } catch (err) {
      console.error('Error fetching blockchain records', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-100 flex items-center gap-2">
            <Boxes className="h-5 w-5 text-indigo-400" />
            <span>Decentralized Blockchain Audit Ledger & Tamper Proofs</span>
          </h1>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Cryptographic SHA-256 Event Anchoring on EVM Smart Contract (AuditLedger.sol)
          </p>
        </div>

        <button
          onClick={loadRecords}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono transition-colors"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh Ledger</span>
        </button>
      </div>
      <div className="p-4 rounded-2xl bg-indigo-950/30 border border-indigo-500/30 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-slate-300">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/40 shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="space-y-0.5">
            <p className="font-bold text-white">Why is Blockchain used here?</p>
            <p className="text-slate-300 text-[11px] leading-relaxed">
              Standard server logs can be altered by rogue administrators to hide leaked papers. In ExamSentinel, every critical access is cryptographically hashed with <strong>SHA-256</strong> and stored on an <strong>immutable blockchain ledger</strong>. Try the <em>Tampering Simulation Sandbox</em> below to see how any database alteration is immediately exposed!
            </p>
          </div>
        </div>
      </div>

      {/* Verification Tool */}
      <BlockchainVerifier initialEventUuid={selectedUuid} />

      {/* Database Tampering Simulation Sandbox */}
      <TamperDemoCard records={records} onTampered={(uuid) => setSelectedUuid(uuid)} />

      {/* On-Chain Explorer Table */}
      <BlockExplorerTable records={records} onSelectEvent={(uuid) => setSelectedUuid(uuid)} />
    </div>
  );
};

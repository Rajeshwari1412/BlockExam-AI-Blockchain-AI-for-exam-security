import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { BlockchainRecord } from '../types';
import { BlockchainVerifier } from '../components/blockchain/BlockchainVerifier';
import { BlockExplorerTable } from '../components/blockchain/BlockExplorerTable';
import { TamperDemoCard } from '../components/blockchain/TamperDemoCard';
import { MerkleProofPanel } from '../components/blockchain/MerkleProofPanel';
import { CandidateCredentialsTable } from '../components/exams/CandidateCredentialsTable';
import { Boxes, ShieldCheck, RefreshCw, Award, GitBranch, List } from 'lucide-react';

interface BlockchainAuditPageProps {
  initialEventUuid?: string;
  initialTab?: 'verify' | 'merkle' | 'explorer' | 'tamper' | 'credentials';
}

export const BlockchainAuditPage: React.FC<BlockchainAuditPageProps> = ({
  initialEventUuid = '',
  initialTab = 'explorer',
}) => {
  const [activeTab, setActiveTab] = useState<'verify' | 'merkle' | 'explorer' | 'tamper' | 'credentials'>(initialTab);
  const [records, setRecords] = useState<BlockchainRecord[]>([]);
  const [selectedUuid, setSelectedUuid] = useState<string>(initialEventUuid);

  const loadRecords = async () => {
    try {
      const data = await api.getBlockchainRecords();
      setRecords(data);
    } catch (err) {
      console.error('Error fetching blockchain records', err);
    }
  };

  useEffect(() => {
    loadRecords();
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialEventUuid) {
      setSelectedUuid(initialEventUuid);
      setActiveTab('verify');
    }
  }, [initialEventUuid]);

  const handleSelectEvent = (uuid: string) => {
    setSelectedUuid(uuid);
    setActiveTab('verify');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Boxes className="h-5 w-5 text-indigo-400" />
            <span>Blockchain Integrity &amp; Verification</span>
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Verify that exam logs and certificates have not been altered in the database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <button
              onClick={() => setActiveTab('verify')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                activeTab === 'verify' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>SHA-256 Verify</span>
            </button>
            <button
              onClick={() => setActiveTab('tamper')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                activeTab === 'tamper' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Boxes className="h-3.5 w-3.5" />
              <span>Tamper Sandbox</span>
            </button>
            <button
              onClick={() => setActiveTab('merkle')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                activeTab === 'merkle' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>Merkle Proofs</span>
            </button>
            <button
              onClick={() => setActiveTab('explorer')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                activeTab === 'explorer' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Ledger Records ({records.length})</span>
            </button>
            <button
              onClick={() => setActiveTab('credentials')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                activeTab === 'credentials' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              <span>Exam Certificates</span>
            </button>
          </div>

          <button
            onClick={loadRecords}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {activeTab === 'verify' && (
        <div className="space-y-6">
          <BlockchainVerifier initialEventUuid={selectedUuid} />
        </div>
      )}

      {activeTab === 'tamper' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/35 text-xs text-amber-200">
            <strong>SIMULATED DEMONSTRATION:</strong> Modifying a record here alters the SQL database copy so you can re-verify against the anchored SHA-256 hash and observe <code className="font-mono">TAMPER_DETECTED</code>.
          </div>
          <TamperDemoCard records={records} onTampered={(uuid) => setSelectedUuid(uuid)} />
          <BlockchainVerifier initialEventUuid={selectedUuid} />
        </div>
      )}

      {activeTab === 'merkle' && (
        <MerkleProofPanel records={records} selectedEventUuid={selectedUuid} />
      )}

      {activeTab === 'explorer' && (
        <BlockExplorerTable records={records} onSelectEvent={handleSelectEvent} />
      )}

      {activeTab === 'credentials' && (
        <CandidateCredentialsTable onVerifyOnChain={handleSelectEvent} />
      )}
    </div>
  );
};

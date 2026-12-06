import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { BlockchainRecord, MerkleBatch, MerkleProofResponse } from '../../types';
import { GitBranch, ShieldCheck, Layers, CheckCircle2, Search, RefreshCw } from 'lucide-react';

interface MerkleProofPanelProps {
  records: BlockchainRecord[];
  selectedEventUuid?: string;
}

export const MerkleProofPanel: React.FC<MerkleProofPanelProps> = ({ records, selectedEventUuid }) => {
  const [batches, setBatches] = useState<MerkleBatch[]>([]);
  const [targetUuid, setTargetUuid] = useState<string>(selectedEventUuid || '');
  const [proofResult, setProofResult] = useState<MerkleProofResponse | null>(null);
  const [isSealing, setIsSealing] = useState<boolean>(false);
  const [isProving, setIsProving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBatches = async () => {
    try {
      const data = await api.getMerkleBatches();
      setBatches(data);
    } catch (err) {
      console.error('Failed to load Merkle batches', err);
    }
  };

  useEffect(() => {
    loadBatches();
  }, []);

  useEffect(() => {
    if (selectedEventUuid) {
      setTargetUuid(selectedEventUuid);
    } else if (!targetUuid && records.length > 0) {
      setTargetUuid(records[0].event_uuid);
    }
  }, [selectedEventUuid, records]);

  const handleSealBatch = async () => {
    setIsSealing(true);
    setErrorMsg(null);
    try {
      await api.anchorMerkleBatch(25);
      await loadBatches();
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Failed to seal Merkle root batch.');
    } finally {
      setIsSealing(false);
    }
  };

  const handleVerifyProof = async () => {
    if (!targetUuid.trim()) return;
    setIsProving(true);
    setErrorMsg(null);
    try {
      const res = await api.getMerkleProof(targetUuid.trim());
      setProofResult(res);
      await loadBatches();
    } catch (err: any) {
      setProofResult(null);
      setErrorMsg(err.response?.data?.detail || 'Could not compute Merkle inclusion proof.');
    } finally {
      setIsProving(false);
    }
  };

  return (
    <div className="p-6 rounded-2xl bg-slate-900/80 border border-slate-800 backdrop-blur-md shadow-2xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-cyan-400" />
            <span>SHA-256 Merkle Tree Batch Anchoring & Inclusion Proofs</span>
          </h3>
          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
            Compress multiple audit events into a single on-chain Merkle Root with O(log n) sibling verification
          </p>
        </div>

        <button
          onClick={handleSealBatch}
          disabled={isSealing || records.length === 0}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold text-xs font-mono shadow-lg transition-all disabled:opacity-50"
        >
          <Layers className={`h-3.5 w-3.5 ${isSealing ? 'animate-spin' : ''}`} />
          <span>{isSealing ? 'Sealing Merkle Root...' : 'Seal New Merkle Root Batch'}</span>
        </button>
      </div>

      {/* Inclusion Proof Lookup */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={targetUuid}
          onChange={(e) => setTargetUuid(e.target.value)}
          placeholder="Enter Event UUID (or click Check Integrity below)"
          className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-500"
        />
        <button
          onClick={handleVerifyProof}
          disabled={isProving || !targetUuid.trim()}
          className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs font-mono transition-colors disabled:opacity-50"
        >
          {isProving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          <span>Generate & Verify Merkle Proof</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-700/60 text-xs font-mono text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Proof Path Visualization */}
      {proofResult && (
        <div className="p-4 rounded-xl bg-slate-950/90 border border-emerald-500/40 space-y-3 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {proofResult.is_verified ? 'MERKLE INCLUSION VERIFIED' : 'MERKLE PROOF MISMATCH'}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 text-[10px]">
              Batch: {proofResult.batch_code} | Leaf #{proofResult.leaf_index + 1} of {proofResult.record_count}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
            <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
              <span className="text-slate-500">Event Leaf SHA-256:</span>
              <div className="text-indigo-300 break-all mt-0.5">{proofResult.leaf_hash}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
              <span className="text-slate-500">Anchored Merkle Root (Block #{proofResult.block_number}):</span>
              <div className="text-emerald-300 break-all mt-0.5">{proofResult.merkle_root}</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-slate-400 text-[11px]">
              Cryptographic Sibling Path ({proofResult.proof.length} hashes):
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              {proofResult.proof.map((step, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px]"
                >
                  <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800/50 uppercase text-[10px]">
                    Step {idx + 1}: {step.position} sibling
                  </span>
                  <span className="text-slate-300 truncate">{step.hash}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Recent Merkle Batches */}
      {batches.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
            Sealed Merkle Root Batches ({batches.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {batches.slice(0, 4).map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs font-mono space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="text-cyan-400 font-bold flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    {b.batch_code}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {b.record_count} leaves • Block #{b.block_number}
                  </span>
                </div>
                <div className="text-[11px] text-indigo-300 truncate" title={b.merkle_root}>
                  Root: {b.merkle_root}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

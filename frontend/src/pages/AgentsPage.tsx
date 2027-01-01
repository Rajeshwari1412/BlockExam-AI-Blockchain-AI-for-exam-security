import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Edge,
  Handle,
  MarkerType,
  MiniMap,
  Node,
  NodeProps,
  Position,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { AgentMetadata, AgentRun } from '../types';

interface AgentNodeData extends Record<string, unknown> {
  agent: AgentMetadata;
  runCount: number;
  alertCount: number;
  avgLatencyMs: number;
  accent: string;
  selected: boolean;
  stepNumber: number;
}

const ACCENT_PALETTE = [
  '#38bdf8', // Activity Monitoring
  '#60a5fa', // Behavioral Analysis
  '#a78bfa', // Anomaly Detection (ML)
  '#f43f5e', // Threat Assessment
  '#c084fc', // Investigation
  '#f59e0b', // Alert & Response
  '#34d399', // Blockchain Audit
];

const LAYOUT_POSITIONS = [
  { x: 30, y: 120 },   // 1. Activity Monitoring
  { x: 270, y: 40 },   // 2. Behavioral Analysis
  { x: 270, y: 210 },  // 3. Anomaly Detection (ML)
  { x: 525, y: 120 },  // 4. Threat Assessment
  { x: 765, y: 40 },   // 5. Investigation
  { x: 765, y: 210 },  // 6. Alert & Response
  { x: 1005, y: 120 }, // 7. Blockchain Audit
];

const AgentFlowNode: React.FC<NodeProps<Node<AgentNodeData>>> = ({ data }) => {
  const { agent, runCount, alertCount, avgLatencyMs, accent, selected, stepNumber } = data;
  return (
    <div
      className={`w-[205px] rounded-2xl p-3.5 transition-all border bg-[#0b132b]/95 backdrop-blur-md cursor-pointer ${
        selected
          ? 'ring-2 ring-blue-400/70 border-blue-400/80 shadow-lg shadow-blue-500/20'
          : 'border-slate-700/80 hover:border-blue-500/50 shadow-xl'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-blue-400 !border-slate-900 !w-2.5 !h-2.5" />
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border"
          style={{ color: accent, borderColor: `${accent}55`, backgroundColor: `${accent}18` }}
        >
          AGENT 0{stepNumber}
        </span>
        <span className="flex items-center gap-1 text-[10px] font-mono text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          {agent.status}
        </span>
      </div>
      <div className="text-[13px] font-bold text-slate-100 leading-snug">{agent.name}</div>
      <div className="text-[10.5px] text-slate-400 mt-0.5 truncate">{agent.model}</div>
      <div className="mt-2.5 pt-2 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
        <span>{runCount} runs</span>
        <span className={alertCount > 0 ? 'text-rose-400 font-semibold' : 'text-slate-500'}>
          {alertCount} alerts
        </span>
        <span>{avgLatencyMs > 0 ? `${avgLatencyMs.toFixed(0)}ms` : '—'}</span>
      </div>
      <Handle type="source" position={Position.Right} className="!bg-purple-400 !border-slate-900 !w-2.5 !h-2.5" />
    </div>
  );
};

const nodeTypes = { agentNode: AgentFlowNode };

export const AgentsPage: React.FC = () => {
  const [agents, setAgents] = useState<AgentMetadata[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const loadAgentData = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [ag, r] = await Promise.all([api.getAgentsStatus(), api.getAgentRuns()]);
      setAgents(ag);
      setRuns(r);
      if (ag.length > 0 && !selectedAgentId) {
        setSelectedAgentId(ag[0].id);
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load agent network data.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAgentData();
  }, []);

  const statsByAgentName = useMemo(() => {
    const map: Record<string, { runs: AgentRun[]; alertCount: number; avgLatencyMs: number }> = {};
    for (const run of runs) {
      const key = run.agent_name.toLowerCase().replace(/\s+/g, '');
      if (!map[key]) map[key] = { runs: [], alertCount: 0, avgLatencyMs: 0 };
      map[key].runs.push(run);
      if (run.status === 'ALERT') map[key].alertCount += 1;
    }
    Object.values(map).forEach((entry) => {
      const total = entry.runs.reduce((sum, r) => sum + (r.execution_time_ms || 0), 0);
      entry.avgLatencyMs = entry.runs.length ? total / entry.runs.length : 0;
    });
    return map;
  }, [runs]);

  const lookupStats = (agent: AgentMetadata) => {
    const byName = statsByAgentName[agent.name.toLowerCase().replace(/\s+/g, '')];
    if (byName) return byName;
    const byId = statsByAgentName[agent.id.toLowerCase().replace(/[\s_-]+/g, '')];
    return byId || { runs: [], alertCount: 0, avgLatencyMs: 0 };
  };

  const flowNodes: Node<AgentNodeData>[] = useMemo(
    () =>
      agents.map((ag, idx) => {
        const st = lookupStats(ag);
        return {
          id: String(idx),
          type: 'agentNode',
          position: LAYOUT_POSITIONS[idx] || { x: idx * 240, y: 120 },
          data: {
            agent: ag,
            runCount: st.runs.length,
            alertCount: st.alertCount,
            avgLatencyMs: st.avgLatencyMs,
            accent: ACCENT_PALETTE[idx % ACCENT_PALETTE.length],
            selected: selectedAgentId === ag.id,
            stepNumber: idx + 1,
          },
        };
      }),
    [agents, statsByAgentName, selectedAgentId]
  );

  const flowEdges: Edge[] = useMemo(() => {
    if (agents.length < 7) return [];
    const pairs: Array<[number, number, string]> = [
      [0, 1, 'telemetry'],
      [0, 2, '10-dim vector'],
      [1, 3, 'baseline Δ'],
      [2, 3, 'outlier score'],
      [3, 4, 'risk context'],
      [3, 5, 'threshold check'],
      [4, 6, 'evidence hash'],
      [5, 6, 'alert anchor'],
    ];
    return pairs.map(([s, t, label], i) => ({
      id: `e-${s}-${t}-${i}`,
      source: String(s),
      target: String(t),
      type: 'smoothstep',
      animated: true,
      label,
      labelStyle: { fill: '#94a3b8', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' },
      labelBgStyle: { fill: '#0b1224', fillOpacity: 0.9 },
      style: { stroke: i % 2 === 0 ? '#3b82f6' : '#8b5cf6', strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: i % 2 === 0 ? '#3b82f6' : '#8b5cf6' },
    }));
  }, [agents.length]);

  const selectedAgent = agents.find((a) => a.id === selectedAgentId) || null;
  const selectedStats = selectedAgent ? lookupStats(selectedAgent) : null;

  const filteredRuns = runs.filter((r) => {
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6 soc-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Bot className="h-5 w-5 text-purple-400" />
            <span>Seven-Agent AI Network</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Interactive React Flow topology mapped to real FastAPI agent status and inference logs.
          </p>
        </div>

        <button
          onClick={loadAgentData}
          disabled={isLoading}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-200 text-xs font-medium transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Network</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* React Flow Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 glass-panel rounded-2xl overflow-hidden h-[430px] relative">
          {isLoading ? (
            <div className="h-full p-6 flex flex-col justify-center gap-3">
              <div className="soc-skeleton h-14 w-3/4 mx-auto" />
              <div className="soc-skeleton h-14 w-5/6 mx-auto" />
              <div className="soc-skeleton h-14 w-2/3 mx-auto" />
            </div>
          ) : (
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.16 }}
              onNodeClick={(_, node) => setSelectedAgentId(node.data.agent.id)}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#1e293b" gap={22} size={1} />
              <Controls />
              <MiniMap
                nodeColor={(n) => (n.data as AgentNodeData)?.accent || '#3b82f6'}
                maskColor="rgba(5, 10, 24, 0.72)"
              />
            </ReactFlow>
          )}
        </div>

        {/* Selected Agent Inspector */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-5 flex flex-col">
          {selectedAgent && selectedStats ? (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-purple-300">
                    {selectedAgent.role}
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">{selectedAgent.name}</h3>
                </div>
                <button
                  onClick={() => setSelectedAgentId(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                  aria-label="Clear selection"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed mt-3">
                {selectedAgent.description}
              </p>

              <div className="grid grid-cols-3 gap-2.5 my-4">
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Runs</div>
                  <div className="text-lg font-bold text-white">{selectedStats.runs.length}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Alerts</div>
                  <div className="text-lg font-bold text-rose-400">{selectedStats.alertCount}</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-[10px] text-slate-400">Avg ms</div>
                  <div className="text-lg font-bold text-blue-300">
                    {selectedStats.avgLatencyMs ? selectedStats.avgLatencyMs.toFixed(1) : '—'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs py-2 px-3 rounded-lg bg-slate-900/70 border border-slate-800 mb-3">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Cpu className="h-3.5 w-3.5 text-purple-400" />
                  Engine
                </span>
                <span className="font-mono text-slate-200 font-semibold">{selectedAgent.model}</span>
              </div>

              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Recent Runs for Agent
              </div>
              <div className="space-y-2 overflow-y-auto max-h-44 pr-1">
                {selectedStats.runs.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No recorded runs yet for this agent. Trigger an event or run the 7-Step Simulator.
                  </p>
                ) : (
                  selectedStats.runs.slice(0, 5).map((r) => (
                    <div key={r.id} className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800/80 text-[11px]">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-blue-300">{r.trigger_event}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${r.status === 'ALERT' ? 'bg-rose-950 text-rose-300' : 'bg-emerald-950 text-emerald-300'}`}>
                          {r.status}
                        </span>
                      </div>
                      <p className="text-slate-300 line-clamp-2">{r.output_summary}</p>
                      <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-1">
                        <Clock className="h-3 w-3" /> {r.execution_time_ms} ms
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-400 p-4">
              <Bot className="h-10 w-10 text-purple-400/50 mb-3" />
              <div className="text-sm font-semibold text-slate-200">Select an Agent Node</div>
              <p className="text-xs text-slate-500 mt-1">
                Click any of the 7 agents in the graph to inspect its responsibilities, latency, and recent runs.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Agent Cards Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {agents.map((ag, idx) => (
          <button
            key={ag.id}
            onClick={() => setSelectedAgentId(ag.id)}
            className={`text-left p-4 rounded-2xl glass-panel transition-all border ${
              selectedAgentId === ag.id ? 'border-blue-500/60 bg-blue-950/20' : 'border-slate-800/80 hover:border-purple-500/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-mono font-bold" style={{ color: ACCENT_PALETTE[idx % ACCENT_PALETTE.length] }}>
                0{idx + 1} • {ag.role}
              </span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            </div>
            <div className="text-sm font-bold text-slate-100">{ag.name}</div>
            <div className="text-[11px] text-slate-400 line-clamp-2 mt-1">{ag.description}</div>
          </button>
        ))}
      </div>

      {/* Execution Logs Table */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-400" />
            <span>Recent Multi-Agent Execution Runs ({filteredRuns.length})</span>
          </h3>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ALERT">ALERT Only</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="SUCCESS">SUCCESS</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="border-b border-slate-800 text-slate-400 text-[10.5px] uppercase">
              <tr>
                <th className="pb-2.5 pr-4 font-semibold">Agent</th>
                <th className="pb-2.5 pr-4 font-semibold">Trigger</th>
                <th className="pb-2.5 pr-4 font-semibold">Output Summary</th>
                <th className="pb-2.5 pr-4 font-semibold">Latency</th>
                <th className="pb-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredRuns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500 font-sans">
                    No matching agent runs found.
                  </td>
                </tr>
              ) : (
                filteredRuns.slice(0, 20).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-2.5 pr-4 text-blue-300 font-semibold whitespace-nowrap">{r.agent_name}</td>
                    <td className="py-2.5 pr-4 text-slate-400 whitespace-nowrap">{r.trigger_event}</td>
                    <td className="py-2.5 pr-4 text-slate-200 max-w-md truncate font-sans" title={r.output_summary}>
                      {r.output_summary}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-400 whitespace-nowrap">{r.execution_time_ms} ms</td>
                    <td className="py-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] border ${
                          r.status === 'ALERT'
                            ? 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                            : 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

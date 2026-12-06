import React, { useEffect, useState } from 'react';
import { MetricCards } from '../components/dashboard/MetricCards';
import { AnomalyTrendChart } from '../components/dashboard/AnomalyTrendChart';
import { ThreatRadarChart } from '../components/dashboard/ThreatRadarChart';
import { RiskDistributionChart } from '../components/dashboard/RiskDistributionChart';
import { AgentNetworkGraph } from '../components/dashboard/AgentNetworkGraph';
import { RecentEventsTable } from '../components/dashboard/RecentEventsTable';
import { NetworkTopologyMap } from '../components/dashboard/NetworkTopologyMap';
import { FeatureAttributionModal } from '../components/dashboard/FeatureAttributionModal';
import { api } from '../services/api';
import { DashboardMetrics, ActivityEvent } from '../types';
import {
  RefreshCw,
  Zap,
  FileSpreadsheet,
  ShieldCheck,
  Cpu,
  BarChart3,
  Layers,
} from 'lucide-react';
import { useWebSocket } from '../context/WebSocketContext';

interface DashboardPageProps {
  onNavigate: (page: string, param?: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [viewMode, setViewMode] = useState<'simple' | 'deep'>('simple');
  const [isXaiModalOpen, setIsXaiModalOpen] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isQuickDemoRunning, setIsQuickDemoRunning] = useState<boolean>(false);
  const [quickDemoMessage, setQuickDemoMessage] = useState<string | null>(null);
  const { latestActivity, latestAlert } = useWebSocket();

  const loadData = async () => {
    try {
      const [m, evts] = await Promise.all([
        api.getDashboardMetrics(),
        api.getActivities({ limit: 8 }),
      ]);
      setMetrics(m);
      setEvents(evts);
    } catch (err) {
      console.error('Error fetching dashboard data', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (latestActivity) {
      setEvents((prev) => [latestActivity, ...prev.slice(0, 7)]);
      loadData();
    }
  }, [latestActivity, latestAlert]);

  const handleRunQuickDemo = async () => {
    setIsQuickDemoRunning(true);
    setQuickDemoMessage('Running 3-step insider threat simulation...');
    try {
      await api.runScenarioStep(1);
      await api.runScenarioStep(2);
      await api.runScenarioStep(3);
      setQuickDemoMessage('Simulation complete: AI detected the anomaly and anchored proof on the blockchain.');
      await loadData();
    } catch (err: any) {
      setQuickDemoMessage(`Error: ${err.message}`);
    } finally {
      setIsQuickDemoRunning(false);
    }
  };

  if (isLoading || !metrics) {
    return (
      <div className="flex h-96 items-center justify-center text-sm text-cyan-400">
        <RefreshCw className="h-5 w-5 animate-spin mr-2" />
        <span>Loading security overview...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Simple Welcome & Quick Actions Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-lg">
        <div>
          <h1 className="text-xl font-bold text-white">Security & Exam Overview</h1>
          <p className="text-sm text-slate-400 mt-1">
            Monitor exam integrity, detect suspicious downloads with AI, and verify tamper-proof records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onNavigate('exams')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Open Exams</span>
          </button>
          <button
            onClick={handleRunQuickDemo}
            disabled={isQuickDemoRunning}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors disabled:opacity-50"
          >
            <Zap className="h-4 w-4" />
            <span>{isQuickDemoRunning ? 'Running Demo...' : 'Test Threat Detection'}</span>
          </button>
          <button
            onClick={() => onNavigate('blockchain')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium text-xs transition-colors"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Verify Proofs</span>
          </button>
          <button
            onClick={loadData}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {quickDemoMessage && (
        <div className="p-3.5 rounded-xl bg-cyan-950/60 border border-cyan-600/50 text-xs text-cyan-200 flex items-center justify-between gap-3">
          <span>{quickDemoMessage}</span>
          <button
            onClick={() => onNavigate('incidents')}
            className="text-cyan-300 font-semibold underline hover:text-white shrink-0"
          >
            Review Alerts &rarr;
          </button>
        </div>
      )}

      {/* 4 Clean KPI Cards */}
      <MetricCards metrics={metrics.summary} onNavigate={onNavigate} />

      {/* View Mode Switcher: Clean Overview vs Technical Deep Dive */}
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
          <button
            onClick={() => setViewMode('simple')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-all ${
              viewMode === 'simple'
                ? 'bg-cyan-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Simple Summary</span>
          </button>
          <button
            onClick={() => setViewMode('deep')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-all ${
              viewMode === 'deep'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Architecture &amp; AI Pipeline</span>
          </button>
        </div>

        <button
          onClick={() => setIsXaiModalOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs transition-colors"
        >
          <Cpu className="h-3.5 w-3.5 text-cyan-400" />
          <span>How AI Scores Risk</span>
        </button>
      </div>

      {viewMode === 'simple' ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AnomalyTrendChart data={metrics.anomaly_trend} />
            <RiskDistributionChart distribution={metrics.risk_distribution} />
          </div>

          <RecentEventsTable
            events={events}
            onVerifyBlockchain={(uuid) => onNavigate('blockchain', uuid)}
          />
        </>
      ) : (
        <>
          <NetworkTopologyMap />
          <AgentNetworkGraph />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <ThreatRadarChart data={metrics.radar_data} />
            <AnomalyTrendChart data={metrics.anomaly_trend} />
            <RiskDistributionChart distribution={metrics.risk_distribution} />
          </div>
        </>
      )}

      <FeatureAttributionModal
        isOpen={isXaiModalOpen}
        onClose={() => setIsXaiModalOpen(false)}
        eventData={null}
      />
    </div>
  );
};

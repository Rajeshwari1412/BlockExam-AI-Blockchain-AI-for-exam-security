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
import { ShieldCheck, RefreshCw, Zap, Cpu } from 'lucide-react';
import { useWebSocket } from '../context/WebSocketContext';

interface DashboardPageProps {
  onNavigate: (page: string, param?: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [isXaiModalOpen, setIsXaiModalOpen] = useState<boolean>(false);
  const [selectedEventData, setSelectedEventData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const { latestActivity, latestAlert } = useWebSocket();

  const loadData = async () => {
    try {
      const [m, evts] = await Promise.all([
        api.getDashboardMetrics(),
        api.getActivities({ limit: 12 })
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
      setEvents((prev) => [latestActivity, ...prev.slice(0, 11)]);
      loadData();
    }
  }, [latestActivity, latestAlert]);

  if (isLoading || !metrics) {
    return (
      <div className="flex h-96 items-center justify-center font-mono text-xs text-cyan-400">
        <RefreshCw className="h-6 w-6 animate-spin mr-2" />
        <span>Initializing Security Operations Center Telemetry Stream...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-cyan-950/40 to-slate-900 border border-slate-800 shadow-xl">
        <div>
          <h1 className="text-xl font-extrabold text-slate-100 flex items-center gap-2">
            <span>ExamSentinel Cyber Defense SOC</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold">
              EVM + ISOLATION FOREST ONLINE
            </span>
          </h1>
          <p className="text-xs text-slate-400 font-mono mt-1">
            Continuous Insider Threat Detection, Behavioral Baselines, Real-Time Alerts & Immutable Blockchain Ledger
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsXaiModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 text-xs font-mono transition-all"
          >
            <Cpu className="h-4 w-4 text-cyan-400" />
            <span>Explainable AI (XAI)</span>
          </button>
          <button
            onClick={() => onNavigate('simulator')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-xs font-mono shadow-lg shadow-cyan-950 transition-all hover:scale-105"
          >
            <Zap className="h-4 w-4" />
            <span>Threat Simulator</span>
          </button>
          <button
            onClick={loadData}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Refresh metrics"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Metric Cards Row */}
      <MetricCards metrics={metrics.summary} />

      {/* Visual Network Defense Topology */}
      <NetworkTopologyMap />

      {/* Agent Coordination Pipeline */}
      <AgentNetworkGraph />

      {/* Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <ThreatRadarChart data={metrics.radar_data} />
        </div>
        <div className="lg:col-span-1">
          <AnomalyTrendChart data={metrics.anomaly_trend} />
        </div>
        <div className="lg:col-span-1">
          <RiskDistributionChart distribution={metrics.risk_distribution} />
        </div>
      </div>

      {/* Real-Time Events Telemetry Table */}
      <RecentEventsTable
        events={events}
        onVerifyBlockchain={(uuid) => onNavigate('blockchain', uuid)}
      />

      {/* Feature Attribution XAI Modal */}
      <FeatureAttributionModal
        isOpen={isXaiModalOpen}
        onClose={() => setIsXaiModalOpen(false)}
        eventData={selectedEventData}
      />
    </div>
  );
};

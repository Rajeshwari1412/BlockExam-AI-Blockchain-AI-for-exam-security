import React from 'react';
import { FileSpreadsheet, AlertOctagon, Flame, ShieldCheck } from 'lucide-react';
import { DashboardMetrics } from '../../types';

interface MetricCardsProps {
  metrics: DashboardMetrics['summary'];
  onNavigate?: (page: string) => void;
}

export const MetricCards: React.FC<MetricCardsProps> = ({ metrics, onNavigate }) => {
  const cards = [
    {
      title: 'Active Exams',
      value: metrics.active_exams || 0,
      sub: `${metrics.total_users || 0} registered accounts`,
      icon: FileSpreadsheet,
      page: 'exams',
      color: 'from-blue-500/15 to-cyan-500/10 text-cyan-300 border-cyan-500/30',
    },
    {
      title: 'Open Security Incidents',
      value: metrics.active_incidents || 0,
      sub: metrics.active_incidents > 0 ? 'Needs analyst review' : 'All clear',
      icon: AlertOctagon,
      page: 'incidents',
      color:
        metrics.active_incidents > 0
          ? 'from-rose-500/20 to-red-500/15 text-rose-300 border-rose-500/40'
          : 'from-slate-800/80 to-slate-900 text-slate-200 border-slate-700',
    },
    {
      title: 'High-Risk Users',
      value: metrics.high_risk_users || 0,
      sub: `${metrics.active_alerts || 0} unread alerts`,
      icon: Flame,
      page: 'incidents',
      color:
        metrics.high_risk_users > 0
          ? 'from-amber-500/20 to-orange-500/15 text-amber-300 border-amber-500/40'
          : 'from-slate-800/80 to-slate-900 text-slate-200 border-slate-700',
    },
    {
      title: 'Blockchain Records',
      value: metrics.blockchain_anchors || 0,
      sub: `${metrics.total_events || 0} total monitored events`,
      icon: ShieldCheck,
      page: 'blockchain',
      color: 'from-emerald-500/15 to-indigo-500/15 text-emerald-300 border-emerald-500/30',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c, i) => {
        const Icon = c.icon;
        return (
          <button
            key={i}
            type="button"
            onClick={() => onNavigate && onNavigate(c.page)}
            className={`text-left p-5 rounded-2xl bg-gradient-to-br ${c.color} border backdrop-blur-md shadow-md transition-all hover:scale-[1.01]`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-300">{c.title}</span>
              <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-700/50">
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <div className="text-3xl font-bold tracking-tight text-white mb-1">
              {c.value}
            </div>
            <div className="text-xs text-slate-400">{c.sub}</div>
          </button>
        );
      })}
    </div>
  );
};

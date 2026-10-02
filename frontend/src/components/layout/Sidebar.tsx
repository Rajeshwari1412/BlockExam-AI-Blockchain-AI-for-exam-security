import React from 'react';
import {
  LayoutDashboard,
  Zap,
  AlertTriangle,
  Activity,
  Boxes,
  Bot,
  FileSpreadsheet,
  Terminal,
  ShieldCheck
} from 'lucide-react';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  activeAlertsCount?: number;
  openIncidentsCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  activeAlertsCount = 0,
  openIncidentsCount = 0
}) => {
  const menuItems = [
    {
      id: 'dashboard',
      label: 'SOC Dashboard',
      icon: LayoutDashboard,
      badge: null,
      color: 'text-cyan-400'
    },
    {
      id: 'simulator',
      label: 'Threat Simulator',
      icon: Zap,
      badge: 'DEMO',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      color: 'text-amber-400'
    },
    {
      id: 'incidents',
      label: 'Incidents & Triage',
      icon: AlertTriangle,
      badge: openIncidentsCount > 0 ? `${openIncidentsCount}` : null,
      badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      color: 'text-rose-400'
    },
    {
      id: 'activities',
      label: 'Activity Stream',
      icon: Activity,
      badge: null,
      color: 'text-emerald-400'
    },
    {
      id: 'blockchain',
      label: 'Blockchain Audit',
      icon: Boxes,
      badge: 'EVM',
      badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
      color: 'text-indigo-400'
    },
    {
      id: 'agents',
      label: 'Agentic AI Matrix',
      icon: Bot,
      badge: '7 Active',
      badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      color: 'text-cyan-400'
    },
    {
      id: 'exams',
      label: 'Exam & Vault Cell',
      icon: FileSpreadsheet,
      badge: null,
      color: 'text-blue-400'
    }
  ];

  return (
    <aside className="w-64 border-r border-slate-800 bg-[#070b14]/95 flex flex-col justify-between p-4 shrink-0">
      <div className="space-y-6">
        <div>
          <p className="px-3 text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-2 font-semibold">
            Operational Modules
          </p>
          <nav className="space-y-1">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-950/80 to-blue-950/40 text-cyan-300 border border-cyan-700/50 shadow-lg shadow-cyan-950/50'
                      : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`h-4 w-4 ${isActive ? 'text-cyan-400' : item.color} transition-colors`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${item.badgeColor || 'bg-slate-800 text-slate-300'}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Security Framework Specs */}
        <div className="rounded-xl p-3 bg-slate-900/60 border border-slate-800/80 font-mono text-[11px] space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span>Isolation Forest:</span>
            <span className="text-emerald-400 font-bold">ONLINE</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Risk Threshold:</span>
            <span className="text-cyan-400 font-bold">&gt;65 Trigger</span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Tamper Detection:</span>
            <span className="text-indigo-400 font-bold">SHA-256</span>
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="pt-4 border-t border-slate-800/80 flex items-center gap-2 text-slate-400 text-xs font-mono">
        <ShieldCheck className="h-4 w-4 text-cyan-400" />
        <span>ExamSentinel AI v1.0</span>
      </div>
    </aside>
  );
};

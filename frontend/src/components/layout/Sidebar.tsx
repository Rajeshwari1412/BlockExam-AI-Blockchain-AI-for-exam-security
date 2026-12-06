import React from 'react';
import {
  LayoutDashboard,
  Zap,
  AlertTriangle,
  Activity,
  Boxes,
  Bot,
  FileSpreadsheet,
  ShieldCheck,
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
  openIncidentsCount = 0,
}) => {
  const mainItems = [
    {
      id: 'dashboard',
      label: 'Overview',
      icon: LayoutDashboard,
      badge: null,
      color: 'text-cyan-400',
    },
    {
      id: 'exams',
      label: 'Exams & Proctoring',
      icon: FileSpreadsheet,
      badge: null,
      color: 'text-blue-400',
    },
    {
      id: 'incidents',
      label: 'Security Alerts',
      icon: AlertTriangle,
      badge: openIncidentsCount > 0 ? `${openIncidentsCount}` : null,
      badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      color: 'text-rose-400',
    },
    {
      id: 'blockchain',
      label: 'Blockchain Proofs',
      icon: Boxes,
      badge: null,
      color: 'text-indigo-400',
    },
  ];

  const toolItems = [
    {
      id: 'simulator',
      label: 'Attack Simulator',
      icon: Zap,
      badge: 'Demo',
      badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
      color: 'text-amber-400',
    },
    {
      id: 'activities',
      label: 'Activity Logs',
      icon: Activity,
      badge: null,
      color: 'text-emerald-400',
    },
    {
      id: 'agents',
      label: 'AI Agents (7)',
      icon: Bot,
      badge: null,
      color: 'text-cyan-400',
    },
  ];

  const renderGroup = (title: string, items: typeof mainItems) => (
    <div className="space-y-1.5">
      <p className="px-3 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
        {title}
      </p>
      <nav className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-all ${
                isActive
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-3 overflow-hidden">
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-400' : item.color}`} />
                <span className="text-sm font-medium truncate">{item.label}</span>
              </div>
              {item.badge && (
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${
                    item.badgeColor || 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );

  return (
    <aside className="w-60 border-r border-slate-800/80 bg-[#070b14]/95 flex flex-col justify-between p-4 shrink-0">
      <div className="space-y-6">
        {renderGroup('Workspace', mainItems)}
        {renderGroup('Monitoring & Demo', toolItems)}
      </div>

      <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-slate-400 text-xs">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span>System Protected</span>
        </div>
        <span className="text-[11px] text-slate-500">v1.0</span>
      </div>
    </aside>
  );
};

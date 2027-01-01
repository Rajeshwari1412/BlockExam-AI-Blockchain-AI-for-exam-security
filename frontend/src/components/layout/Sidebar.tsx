import React from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Boxes,
  BrainCircuit,
  Camera,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FlaskConical,
  GitBranch,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Users,
  X,
  Zap,
  Fingerprint,
} from 'lucide-react';
import { RoleType } from '../../types';

interface SidebarProps {
  currentPage: string;
  userRole?: RoleType;
  onNavigate: (page: string) => void;
  activeAlertsCount?: number;
  openIncidentsCount?: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | null;
  badgeColor?: string;
  color: string;
  roles: RoleType[];
}

const ALL_ROLES: RoleType[] = [
  'Super Admin',
  'Security Analyst',
  'Exam Admin',
  'Question Paper Manager',
  'Invigilator',
  'Candidate',
];

const OPS_ROLES: RoleType[] = ['Super Admin', 'Security Analyst', 'Exam Admin'];

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  userRole,
  onNavigate,
  activeAlertsCount = 0,
  openIncidentsCount = 0,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const groups: Array<{ title: string; items: NavItem[] }> = [
    {
      title: 'Command Center',
      items: [
        { id: 'dashboard', label: 'SOC Dashboard', icon: LayoutDashboard, color: 'text-blue-400', roles: ALL_ROLES },
        {
          id: 'agents',
          label: '7-Agent Network',
          icon: Bot,
          badge: 'Flow',
          badgeColor: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
          color: 'text-purple-400',
          roles: ['Super Admin', 'Security Analyst', 'Exam Admin', 'Question Paper Manager'],
        },
      ],
    },
    {
      title: 'Monitoring & AI',
      items: [
        {
          id: 'activities',
          label: 'Activity Monitor',
          icon: Activity,
          color: 'text-cyan-400',
          roles: ['Super Admin', 'Security Analyst', 'Exam Admin', 'Question Paper Manager', 'Invigilator'],
        },
        {
          id: 'ml-intel',
          label: 'ML & Explainable AI',
          icon: BrainCircuit,
          color: 'text-violet-400',
          roles: OPS_ROLES,
        },
        {
          id: 'incidents',
          label: 'Incidents & Alerts',
          icon: AlertTriangle,
          badge: openIncidentsCount > 0 ? `${openIncidentsCount}` : activeAlertsCount > 0 ? `${activeAlertsCount}` : null,
          badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
          color: 'text-rose-400',
          roles: OPS_ROLES,
        },
      ],
    },
    {
      title: 'Examinations',
      items: [
        { id: 'exams', label: 'Exam Management', icon: FileSpreadsheet, color: 'text-sky-400', roles: ALL_ROLES },
        {
          id: 'vault',
          label: 'Question Paper Vault',
          icon: Lock,
          color: 'text-indigo-400',
          roles: ['Super Admin', 'Question Paper Manager', 'Exam Admin', 'Security Analyst'],
        },
        {
          id: 'proctoring',
          label: 'Live Proctoring',
          icon: Camera,
          color: 'text-rose-400',
          roles: ['Super Admin', 'Invigilator', 'Exam Admin', 'Security Analyst'],
        },
      ],
    },
    {
      title: 'Blockchain Integrity',
      items: [
        {
          id: 'blockchain',
          label: 'Audit Explorer',
          icon: Boxes,
          color: 'text-indigo-400',
          roles: ['Super Admin', 'Security Analyst', 'Exam Admin', 'Question Paper Manager', 'Invigilator'],
        },
        {
          id: 'verify-hash',
          label: 'SHA-256 Verifier',
          icon: Fingerprint,
          color: 'text-emerald-400',
          roles: ALL_ROLES,
        },
        {
          id: 'merkle',
          label: 'Merkle Proofs',
          icon: GitBranch,
          color: 'text-cyan-400',
          roles: ['Super Admin', 'Security Analyst', 'Exam Admin', 'Question Paper Manager'],
        },
        {
          id: 'tamper',
          label: 'Tamper Sandbox',
          icon: FlaskConical,
          badge: 'Sim',
          badgeColor: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
          color: 'text-amber-400',
          roles: OPS_ROLES,
        },
      ],
    },
    {
      title: 'Simulation & Admin',
      items: [
        {
          id: 'simulator',
          label: '7-Step Simulator',
          icon: Zap,
          badge: 'Demo',
          badgeColor: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
          color: 'text-amber-400',
          roles: OPS_ROLES,
        },
        {
          id: 'users',
          label: 'Users & Security',
          icon: Users,
          color: 'text-blue-400',
          roles: ALL_ROLES,
        },
      ],
    },
  ];

  const handleSelect = (id: string) => {
    onNavigate(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between">
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div className="flex items-center justify-between px-1 md:hidden mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Navigation</span>
          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg bg-slate-800/80 text-slate-300 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {groups.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !userRole || item.roles.includes(userRole)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[10px] uppercase tracking-[0.1em] text-slate-500 font-semibold">
                  {group.title}
                </p>
              )}
              <nav className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    currentPage === item.id ||
                    (item.id === 'incidents' && currentPage === 'incident-detail');
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelect(item.id)}
                      title={collapsed ? item.label : undefined}
                      className={`w-full flex items-center ${
                        collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                      } py-2 rounded-xl text-left transition-all duration-150 ${
                        isActive
                          ? 'bg-gradient-to-r from-blue-600/25 to-purple-600/15 text-white border border-blue-500/40 shadow-sm shadow-blue-500/10'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/55 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-blue-400' : item.color}`} />
                        {!collapsed && <span className="text-[13px] font-medium truncate">{item.label}</span>}
                      </div>
                      {!collapsed && item.badge && (
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border shrink-0 ${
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
        })}
      </div>

      <div className="p-3 border-t border-slate-800/80 space-y-2.5 shrink-0">
        {!collapsed && (
          <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-emerald-950/30 border border-emerald-500/20 text-[11px] text-emerald-300">
            <span className="flex items-center gap-1.5 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              SOC Monitoring
            </span>
            <span className="font-mono text-[10px] text-emerald-400/80">ACTIVE</span>
          </div>
        )}

        <button
          onClick={onToggleCollapse}
          className="hidden md:flex w-full items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-100 text-xs transition-colors"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-3.5 w-3.5" /><span>Collapse</span></>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden md:block shrink-0 border-r border-slate-800/80 bg-[#070d1f]/95 transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[82vw] h-full bg-[#070d1f] border-r border-slate-800 shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};

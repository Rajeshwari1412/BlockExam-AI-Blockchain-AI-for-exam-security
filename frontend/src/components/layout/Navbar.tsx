import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useWebSocket } from '../../context/WebSocketContext';
import {
  ShieldAlert,
  UserCheck,
  ChevronDown,
  HelpCircle,
  KeyRound,
  LogOut,
  Menu,
  Radio,
} from 'lucide-react';
import { GuideModal } from './GuideModal';
import { MFASetupModal } from './MFASetupModal';

interface NavbarProps {
  currentPageLabel: string;
  onNavigate: (page: string) => void;
  onOpenMobileMenu: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPageLabel,
  onNavigate,
  onOpenMobileMenu,
}) => {
  const { user, switchDemoUser, logout } = useAuth();
  const { isConnected } = useWebSocket();
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isMfaOpen, setIsMfaOpen] = useState<boolean>(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState<boolean>(false);

  const demoAccounts = [
    { name: 'Sarah Connor', email: 'analyst@examsentinel.edu', role: 'Security Analyst' },
    { name: 'Dr. Eleanor Vance', email: 'superadmin@examsentinel.edu', role: 'Super Admin' },
    { name: 'Prof. Marcus Brody', email: 'examadmin@examsentinel.edu', role: 'Exam Admin' },
    { name: 'Dr. Robert Langdon', email: 'qp.manager@examsentinel.edu', role: 'Question Paper Manager' },
    { name: 'Prof. John Keating', email: 'invigilator.alpha@examsentinel.edu', role: 'Invigilator' },
    { name: 'Alice Montgomery', email: 'candidate.01@examsentinel.edu', role: 'Candidate' },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-[#070d1f]/90 backdrop-blur-md">
        <div className="flex h-16 items-center justify-between px-4 md:px-6 gap-3">
          {/* Brand & Active Route */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onOpenMobileMenu}
              className="md:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              className="flex items-center gap-2.5 text-left"
              onClick={() => onNavigate('dashboard')}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-blue-500 to-purple-600 shadow-lg shadow-blue-500/20">
                <ShieldAlert className="h-5 w-5 text-white" />
              </div>
              <div className="hidden sm:block">
                <div className="font-bold text-sm tracking-tight text-white leading-tight">
                  ExamSentinel AI
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Radio className={`h-3 w-3 ${isConnected ? 'text-emerald-400 animate-pulse' : 'text-amber-400'}`} />
                  <span>{isConnected ? 'WebSocket live' : 'Connecting…'}</span>
                </div>
              </div>
            </button>

            <div className="hidden lg:flex items-center gap-2 pl-4 ml-2 border-l border-slate-800">
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Module</span>
              <span className="text-sm font-semibold text-blue-300 truncate">{currentPageLabel}</span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsGuideOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/70 text-xs text-slate-200 transition-colors"
            >
              <HelpCircle className="h-3.5 w-3.5 text-blue-400" />
              <span className="hidden sm:inline">Guide</span>
            </button>

            <button
              onClick={() => setIsMfaOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-emerald-500/30 text-xs text-emerald-300 transition-colors"
              title="Two-Factor Authentication (TOTP)"
            >
              <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">TOTP MFA</span>
            </button>

            {/* Demo Role Switcher */}
            <div className="relative">
              <button
                onClick={() => setRoleMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-blue-500/30 text-xs text-slate-100 transition-colors"
              >
                <UserCheck className="h-3.5 w-3.5 text-blue-400" />
                <span className="max-w-[120px] truncate font-medium hidden sm:inline">
                  {user?.role}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              {roleMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setRoleMenuOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-[#0b1224] border border-slate-700/80 shadow-2xl p-1.5 z-50">
                    <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-800 mb-1">
                      <span className="text-[11px] text-slate-400 font-semibold">Switch Demo Role</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono">
                        DEMO
                      </span>
                    </div>
                    {demoAccounts.map((acc) => (
                      <button
                        key={acc.email}
                        onClick={() => {
                          setRoleMenuOpen(false);
                          switchDemoUser(acc.email);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex flex-col transition-colors ${
                          user?.email === acc.email
                            ? 'bg-blue-600/20 text-blue-200 border border-blue-500/40'
                            : 'hover:bg-slate-800/80 text-slate-200 border border-transparent'
                        }`}
                      >
                        <span className="font-semibold">{acc.role}</span>
                        <span className="text-[11px] text-slate-400">{acc.name}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/60 text-xs text-rose-200 transition-colors"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <GuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} onNavigate={onNavigate} />
      <MFASetupModal isOpen={isMfaOpen} onClose={() => setIsMfaOpen(false)} userEmail={user?.email} />
    </>
  );
};

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useWebSocket } from '../../context/WebSocketContext';
import { useTheme } from '../../context/ThemeContext';
import {
  ShieldAlert,
  Sun,
  Moon,
  UserCheck,
  ChevronDown,
  HelpCircle,
  KeyRound,
  LogOut,
} from 'lucide-react';
import { GuideModal } from './GuideModal';
import { MFASetupModal } from './MFASetupModal';

interface NavbarProps {
  onNavigate: (page: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onNavigate }) => {
  const { user, switchDemoUser, logout } = useAuth();
  const { isConnected } = useWebSocket();
  const { theme, toggleTheme } = useTheme();
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isMfaOpen, setIsMfaOpen] = useState<boolean>(false);

  const demoAccounts = [
    { name: 'Sarah Connor', email: 'analyst@examsentinel.edu', role: 'Security Analyst' },
    { name: 'Dr. Robert Langdon', email: 'qp.manager@examsentinel.edu', role: 'Question Paper Manager' },
    { name: 'Dr. Eleanor Vance', email: 'superadmin@examsentinel.edu', role: 'Super Admin' },
    { name: 'Prof. Marcus Brody', email: 'examadmin@examsentinel.edu', role: 'Exam Admin' },
    { name: 'Prof. John Keating', email: 'invigilator.alpha@examsentinel.edu', role: 'Invigilator' },
    { name: 'Alice Montgomery', email: 'candidate.01@examsentinel.edu', role: 'Candidate' },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-[#070b14]/90 backdrop-blur-md">
        <div className="flex h-16 items-center justify-between px-6">
          {/* Brand */}
          <div
            className="flex items-center gap-3 cursor-pointer"
            onClick={() => onNavigate('dashboard')}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 shadow-md shadow-cyan-500/20">
              <ShieldAlert className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-base tracking-tight text-white">
                ExamSentinel AI
              </span>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    isConnected ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{isConnected ? 'Live protection active' : 'Connecting...'}</span>
              </div>
            </div>
          </div>

          {/* Clean Right Actions */}
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsGuideOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 text-xs text-slate-200 transition-colors"
            >
              <HelpCircle className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Guide</span>
            </button>

            <button
              onClick={() => setIsMfaOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 text-xs text-emerald-300 transition-colors"
              title="Two-Factor Authentication (TOTP)"
            >
              <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">2FA Security</span>
            </button>

            {/* Role Switcher */}
            <div className="relative group">
              <button className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700/70 text-xs text-slate-200 transition-colors">
                <UserCheck className="h-3.5 w-3.5 text-cyan-400" />
                <span className="max-w-[130px] truncate font-medium">
                  {user?.role || 'Switch Role'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              <div className="absolute right-0 mt-1 w-60 rounded-xl bg-slate-900 border border-slate-800 shadow-2xl p-1.5 hidden group-hover:block z-50">
                <p className="text-[11px] text-slate-400 px-2.5 py-1 font-medium">
                  Switch Demo Account
                </p>
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    onClick={() => switchDemoUser(acc.email)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex flex-col transition-colors ${
                      user?.email === acc.email
                        ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-800/50'
                        : 'hover:bg-slate-800 text-slate-200'
                    }`}
                  >
                    <span className="font-semibold">{acc.role}</span>
                    <span className="text-[11px] text-slate-400">{acc.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg bg-slate-800/60 hover:bg-slate-800 border border-slate-700/50 text-slate-300 hover:text-cyan-400 transition-colors"
              title="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/60 text-xs text-rose-200 transition-colors"
              title="Sign Out / Register New Account"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <GuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        onNavigate={onNavigate}
      />

      <MFASetupModal
        isOpen={isMfaOpen}
        onClose={() => setIsMfaOpen(false)}
        userEmail={user?.email}
      />
    </>
  );
};

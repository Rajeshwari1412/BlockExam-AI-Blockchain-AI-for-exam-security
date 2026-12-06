import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, Lock, Mail, ArrowRight, UserPlus, User, Building2, Briefcase } from 'lucide-react';

export const LoginPage: React.FC<{ onLoginSuccess: () => void }> = ({ onLoginSuccess }) => {
  const { login, register, switchDemoUser } = useAuth();
  const [mode, setMode] = useState<'register' | 'login'>('register');

  // Shared credentials
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  // Registration fields
  const [fullName, setFullName] = useState<string>('');
  const [role, setRole] = useState<string>('Candidate');
  const [department, setDepartment] = useState<string>('Computer Science & Engineering');

  // Login MFA
  const [totpCode, setTotpCode] = useState<string>('');
  const [mfaRequired, setMfaRequired] = useState<boolean>(false);

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const roles = [
    'Candidate',
    'Invigilator',
    'Exam Admin',
    'Question Paper Manager',
    'Security Analyst',
  ];

  const handleModeChange = (nextMode: 'register' | 'login') => {
    setMode(nextMode);
    setError(null);
    setMfaRequired(false);
    setTotpCode('');
    if (nextMode === 'login' && !email) {
      setEmail('analyst@examsentinel.edu');
      setPassword('Sentinel@2026');
    } else if (nextMode === 'register' && email === 'analyst@examsentinel.edu') {
      setEmail('');
      setPassword('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      if (mode === 'register') {
        if (!fullName.trim()) {
          setError('Please enter your full name.');
          setIsLoading(false);
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          setIsLoading(false);
          return;
        }
        await register({
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          role,
          department: department.trim() || 'Examination Division',
        });
        onLoginSuccess();
      } else {
        await login(email.trim(), password, mfaRequired ? totpCode : undefined);
        onLoginSuccess();
      }
    } catch (err: any) {
      if (!err.response) {
        setError('Cannot reach backend server (port 8000). Please make sure the FastAPI server is running.');
      } else {
        const detail = err.response?.data?.detail;
        if (typeof detail === 'string' && detail.startsWith('MFA_REQUIRED')) {
          setMfaRequired(true);
          setError('Two-Factor Authentication is enabled. Enter your 6-digit TOTP code.');
        } else if (Array.isArray(detail) && detail.length > 0) {
          setError(detail.map((d: any) => d.msg || 'Invalid input').join(', '));
        } else {
          setError(typeof detail === 'string' ? detail : 'Request failed. Please check your details.');
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const quickLogins = [
    { role: 'Security Analyst', email: 'analyst@examsentinel.edu' },
    { role: 'Question Paper Manager', email: 'qp.manager@examsentinel.edu' },
    { role: 'Exam Admin', email: 'examadmin@examsentinel.edu' },
    { role: 'Super Admin', email: 'superadmin@examsentinel.edu' },
    { role: 'Candidate', email: 'candidate.01@examsentinel.edu' },
    { role: 'Invigilator', email: 'invigilator.alpha@examsentinel.edu' },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#070b14] relative overflow-hidden">
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md p-7 rounded-3xl bg-slate-900/95 border border-slate-800 shadow-2xl backdrop-blur-xl relative z-10 space-y-5">
        <div className="text-center space-y-1.5">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/30 text-white mb-1">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">ExamSentinel AI</h1>
          <p className="text-xs text-slate-400">
            Secure Examination &amp; Blockchain Integrity Platform
          </p>
        </div>

        {/* Register / Sign In Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => handleModeChange('register')}
            className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'register'
                ? 'bg-cyan-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Register</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('login')}
            className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all ${
              mode === 'login'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-200 text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-slate-300 mb-1 font-medium">Full Name</label>
                <div className="relative">
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajeshwari K"
                    required
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-cyan-500"
                  />
                  <User className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Role</label>
                  <div className="relative">
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-cyan-500"
                    >
                      {roles.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <Briefcase className="absolute left-3 top-3 h-4 w-4 text-slate-500 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 mb-1 font-medium">Department</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Examination Division"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-cyan-500"
                    />
                    <Building2 className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                  </div>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-slate-300 mb-1 font-medium">Email Address</label>
            <div className="relative">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-cyan-500"
              />
              <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 mb-1 font-medium">Password</label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-cyan-500"
              />
              <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
            </div>
          </div>

          {mode === 'login' && mfaRequired && (
            <div>
              <label className="block text-cyan-400 mb-1 font-medium">
                6-Digit TOTP Authenticator Code
              </label>
              <input
                type="text"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                required
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-cyan-500/60 text-cyan-300 tracking-widest text-center text-sm focus:outline-none focus:border-cyan-400"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-950 transition-all disabled:opacity-50"
          >
            <span>
              {isLoading
                ? mode === 'register'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : mode === 'register'
                ? 'Create Account & Enter Platform'
                : 'Sign In'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {/* Quick Demo Access */}
        <div className="pt-4 border-t border-slate-800/80 space-y-2">
          <p className="text-[11px] text-slate-400 text-center">
            Or try instantly with a demo role:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {quickLogins.map((q) => (
              <button
                key={q.email}
                type="button"
                onClick={async () => {
                  try {
                    await switchDemoUser(q.email);
                    onLoginSuccess();
                  } catch (err: any) {
                    setError(err.response?.data?.detail || 'Could not connect to backend.');
                  }
                }}
                className="p-2 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300 text-left transition-colors"
              >
                <div className="font-semibold text-cyan-400 truncate">{q.role}</div>
                <div className="text-[10px] text-slate-500 truncate">{q.email}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

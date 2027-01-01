import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { RoleType, User } from '../types';
import { MFASetupModal } from '../components/layout/MFASetupModal';

const ROLE_OPTIONS: RoleType[] = [
  'Super Admin',
  'Security Analyst',
  'Exam Admin',
  'Question Paper Manager',
  'Invigilator',
  'Candidate',
];

export const UsersSecurityPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const canViewDirectory =
    currentUser?.role === 'Super Admin' ||
    currentUser?.role === 'Security Analyst' ||
    currentUser?.role === 'Exam Admin';
  const canManageStatus = currentUser?.role === 'Super Admin';

  const [users, setUsers] = useState<User[]>([]);
  const [loginHistory, setLoginHistory] = useState<Array<{
    id: string;
    email: string;
    ip_address?: string | null;
    success: boolean;
    failure_reason?: string | null;
    timestamp: string;
  }>>([]);
  const [mfaStatus, setMfaStatus] = useState<{ mfa_enabled: boolean; verified_at?: string | null } | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [mfaModalOpen, setMfaModalOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    role: 'Candidate' as RoleType,
    department: 'Examination Division',
    password: '',
  });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [mfa, history] = await Promise.all([
        api.getMfaStatus(),
        api.getLoginHistory(30),
      ]);
      setMfaStatus(mfa);
      setLoginHistory(history);
      if (canViewDirectory) {
        const list = await api.getUsers();
        setUsers(list);
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load security settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [canViewDirectory]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    setSuccess('');
    try {
      await api.register(form);
      setSuccess(`Account created for ${form.email} (${form.role}).`);
      setCreateOpen(false);
      setForm({
        full_name: '',
        email: '',
        role: 'Candidate',
        department: 'Examination Division',
        password: '',
      });
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Registration failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleSuspend = async (target: User) => {
    const nextSuspended = !target.is_suspended;
    if (!window.confirm(`${nextSuspended ? 'Suspend' : 'Reactivate'} account ${target.email}?`)) return;
    setError('');
    setSuccess('');
    try {
      await api.updateUserStatus(target.id, nextSuspended);
      setSuccess(`${target.email} is now ${nextSuspended ? 'SUSPENDED' : 'ACTIVE'}.`);
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Failed to update account status.');
    }
  };

  const filtered = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6 soc-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-400" />
            <span>User Management &amp; Security Settings</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Manage personal TOTP MFA settings and view/provision RBAC accounts via FastAPI.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          {canViewDirectory && (
            <button
              onClick={() => setCreateOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> Provision User
            </button>
          )}
        </div>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">{error}</div>}
      {success && <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200">{success}</div>}

      {/* Personal Security / TOTP MFA Card */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className={`p-3 rounded-xl border ${mfaStatus?.mfa_enabled ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-400' : 'bg-amber-950/50 border-amber-500/35 text-amber-400'}`}>
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-white">Two-Factor Authentication (RFC 6238 TOTP)</h3>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  mfaStatus?.mfa_enabled
                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600/60'
                    : 'bg-amber-950/80 text-amber-300 border-amber-600/60'
                }`}
              >
                {loading ? 'CHECKING' : mfaStatus?.mfa_enabled ? 'ENABLED' : 'DISABLED'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Signed in as <strong className="text-slate-200">{currentUser?.email}</strong> ({currentUser?.role}). Protect logins with Google Authenticator or Authy.
            </p>
          </div>
        </div>

        <button
          onClick={() => setMfaModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold shrink-0"
        >
          {mfaStatus?.mfa_enabled ? 'Manage 2FA' : 'Enable TOTP 2FA'}
        </button>
      </div>

      {/* User Directory */}
      {canViewDirectory ? (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-400" />
              <span>Account Directory ({filtered.length} / {users.length})</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email…"
                  className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="ALL">All Roles</option>
                {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400 text-[10.5px] uppercase">
                <tr>
                  <th className="pb-2.5 pr-4">User</th>
                  <th className="pb-2.5 pr-4">Role</th>
                  <th className="pb-2.5 pr-4">Department</th>
                  <th className="pb-2.5 pr-4">Risk Tier</th>
                  <th className="pb-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-slate-100">{u.full_name}</div>
                      <div className="text-[11px] font-mono text-slate-400">{u.email}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] bg-blue-500/15 text-blue-300 border border-blue-500/30">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-300">{u.department || '—'}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`font-mono text-[10px] px-2 py-0.5 rounded border ${
                          u.risk_tier === 'CRITICAL' || u.risk_tier === 'HIGH'
                            ? 'bg-rose-950/70 text-rose-300 border-rose-700/60'
                            : u.risk_tier === 'MEDIUM'
                            ? 'bg-amber-950/70 text-amber-300 border-amber-700/60'
                            : 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60'
                        }`}
                      >
                        {u.risk_tier}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        {u.is_suspended ? (
                          <span className="flex items-center gap-1 text-rose-300 text-[11px]">
                            <ShieldAlert className="h-3.5 w-3.5" /> Suspended
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-emerald-300 text-[11px]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Active
                          </span>
                        )}
                        {canManageStatus && u.id !== currentUser?.id && (
                          <button
                            onClick={() => handleToggleSuspend(u)}
                            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold border ${
                              u.is_suspended
                                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50 hover:bg-emerald-900/60'
                                : 'bg-rose-950/60 text-rose-300 border-rose-700/50 hover:bg-rose-900/60'
                            }`}
                          >
                            {u.is_suspended ? 'Activate' : 'Suspend'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Account quarantine actions are performed via <strong>Incidents &amp; Alerts</strong> (`POST /api/v1/incidents/{'{id}'}/action`). User deletion/editing endpoints are not exposed by the backend.
          </p>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-5 text-xs text-slate-400">
          Your role ({currentUser?.role}) has access to personal security settings (TOTP MFA) above. The full account directory is restricted to Super Admin and Security Analyst roles.
        </div>
      )}

      {/* Login History Audit Table */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-400" />
            <span>
              {currentUser?.role === 'Super Admin' || currentUser?.role === 'Security Analyst'
                ? 'System Login History'
                : 'My Recent Login Activity'} ({loginHistory.length})
            </span>
          </h3>
        </div>
        {loginHistory.length === 0 ? (
          <p className="text-xs text-slate-400">No login records recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400 text-[10.5px] uppercase">
                <tr>
                  <th className="pb-2 pr-4">Timestamp (UTC)</th>
                  <th className="pb-2 pr-4">Email</th>
                  <th className="pb-2 pr-4">IP Address</th>
                  <th className="pb-2">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {loginHistory.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-800/35 transition-colors">
                    <td className="py-2 pr-4 font-mono text-[11px] text-slate-400">
                      {new Date(h.timestamp).toISOString().replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="py-2 pr-4 text-slate-200 font-mono text-[11px]">{h.email}</td>
                    <td className="py-2 pr-4 text-slate-400 font-mono text-[11px]">{h.ip_address || '—'}</td>
                    <td className="py-2">
                      {h.success ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-950/70 text-emerald-300 border border-emerald-700/50">
                          SUCCESS
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-rose-950/70 text-rose-300 border border-rose-700/50">
                          FAILED{h.failure_reason ? ` · ${h.failure_reason}` : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Provision User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-panel rounded-2xl w-full max-w-md border border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">Provision New Account</h3>
              <button onClick={() => setCreateOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Full Name</label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Role</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as RoleType })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  >
                    {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Department</label>
                  <input
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-xs text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  {creating ? 'Creating…' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <MFASetupModal
        isOpen={mfaModalOpen}
        onClose={() => {
          setMfaModalOpen(false);
          load();
        }}
        userEmail={currentUser?.email}
      />
    </div>
  );
};

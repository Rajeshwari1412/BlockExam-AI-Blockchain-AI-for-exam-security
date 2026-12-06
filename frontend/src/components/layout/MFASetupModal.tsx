import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import { ShieldCheck, KeyRound, X, Copy, CheckCircle2, AlertTriangle, Lock } from 'lucide-react';

interface MFASetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string;
}

// Pure WebCrypto RFC 6238 TOTP generator for in-browser authenticator preview/testing
async function computeTotpCodeWebCrypto(base32Secret: string): Promise<string> {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = base32Secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const keyBytes = new Uint8Array(bytes);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const msg = new ArrayBuffer(8);
  const view = new DataView(msg);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await window.crypto.subtle.sign('HMAC', cryptoKey, msg));
  const offset = sig[sig.length - 1] & 0x0f;
  const bin =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  return String(bin % 1000000).padStart(6, '0');
}

export const MFASetupModal: React.FC<MFASetupModalProps> = ({ isOpen, onClose, userEmail }) => {
  const [mfaEnabled, setMfaEnabled] = useState<boolean>(false);
  const [secret, setSecret] = useState<string>('');
  const [otpauthUri, setOtpauthUri] = useState<string>('');
  const [previewCode, setPreviewCode] = useState<string>('');
  const [codeInput, setCodeInput] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const loadStatus = async () => {
    try {
      const res = await api.getMfaStatus();
      setMfaEnabled(res.mfa_enabled);
    } catch (err) {
      console.error('Failed to load MFA status', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setStatusMsg(null);
      setErrorMsg(null);
      setCodeInput('');
      loadStatus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!secret || !isOpen) return;
    let active = true;
    const updateCode = async () => {
      try {
        const c = await computeTotpCodeWebCrypto(secret);
        if (active) setPreviewCode(c);
      } catch {
        // Ignore if crypto.subtle unavailable
      }
    };
    updateCode();
    const timer = setInterval(updateCode, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [secret, isOpen]);

  if (!isOpen) return null;

  const handleStartSetup = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.setupMfa();
      setSecret(res.secret);
      setOtpauthUri(res.otpauth_uri);
      setMfaEnabled(res.mfa_enabled);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Failed to generate TOTP secret.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerify = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.verifyMfa(codeInput);
      setMfaEnabled(res.mfa_enabled);
      setSecret('');
      setOtpauthUri('');
      setCodeInput('');
      setStatusMsg('RFC 6238 TOTP Multi-Factor Authentication is now ACTIVE on your account.');
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Invalid 6-digit TOTP code.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisable = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.disableMfa(codeInput);
      setMfaEnabled(res.mfa_enabled);
      setCodeInput('');
      setStatusMsg('TOTP Multi-Factor Authentication has been disabled.');
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || 'Enter a valid 6-digit code to disable MFA.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                Zero-Trust TOTP Multi-Factor Authentication
              </h3>
              <p className="text-[11px] font-mono text-slate-400">
                RFC 6238 Authenticator Lock • {userEmail}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono">
          <span className="text-slate-400">MFA Protection Status:</span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-bold border ${
              mfaEnabled
                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-600'
                : 'bg-amber-950/60 text-amber-300 border-amber-600'
            }`}
          >
            {mfaEnabled ? 'ENABLED (TOTP ACTIVE)' : 'NOT ENROLLED'}
          </span>
        </div>

        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-600 text-xs font-mono text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-600 text-xs font-mono text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!mfaEnabled && !secret && (
          <div className="space-y-3 text-xs text-slate-300">
            <p className="leading-relaxed">
              Protect high-privilege SOC triage, question paper vault access, and exam submissions with standard 30-second rotating TOTP codes (compatible with Google Authenticator &amp; Authy).
            </p>
            <button
              onClick={handleStartSetup}
              disabled={isBusy}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold font-mono text-xs shadow-lg"
            >
              Generate TOTP Enrollment Secret
            </button>
          </div>
        )}

        {secret && (
          <div className="space-y-4 text-xs font-mono">
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-slate-400">
                <span>Base32 Secret Key:</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(secret);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copied ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <div className="text-cyan-300 font-bold tracking-widest break-all">{secret}</div>
              <div className="text-[10px] text-slate-500 break-all pt-1">
                URI: {otpauthUri}
              </div>
              {previewCode && (
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">In-Browser Authenticator Preview:</span>
                  <button
                    type="button"
                    onClick={() => setCodeInput(previewCode)}
                    className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-700 text-indigo-200 font-bold hover:bg-indigo-900"
                    title="Click to autofill"
                  >
                    {previewCode} (Use)
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit code"
                className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-cyan-300 tracking-widest text-center focus:outline-none focus:border-cyan-500"
              />
              <button
                onClick={handleVerify}
                disabled={isBusy || codeInput.length !== 6}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50"
              >
                Verify &amp; Enable
              </button>
            </div>
          </div>
        )}

        {mfaEnabled && (
          <div className="space-y-3 text-xs font-mono">
            <p className="text-slate-400 text-[11px]">
              To disable TOTP MFA, enter a current 6-digit code from your authenticator app:
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit code"
                className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 tracking-widest text-center focus:outline-none focus:border-rose-500"
              />
              <button
                onClick={handleDisable}
                disabled={isBusy || codeInput.length !== 6}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-bold disabled:opacity-50 flex items-center gap-1"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Disable MFA</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

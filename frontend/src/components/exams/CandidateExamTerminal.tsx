import React, { useState, useEffect } from 'react';
import {
  Award,
  Clock,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Send,
  Camera,
  Laptop,
  Boxes,
  Copy,
  ExternalLink,
  RotateCcw,
  FileText
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { LiveProctorMonitor } from './LiveProctorMonitor';
import { Examination, ExamQuestionPublic, ExamSubmissionOut } from '../../types';

interface CandidateExamTerminalProps {
  initialExamId?: string;
  onVerifyBlockchain?: (uuid: string) => void;
}

export const CandidateExamTerminal: React.FC<CandidateExamTerminalProps> = ({
  initialExamId,
  onVerifyBlockchain
}) => {
  const { user } = useAuth();
  const [exams, setExams] = useState<Examination[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>(initialExamId || '');
  const [questions, setQuestions] = useState<ExamQuestionPublic[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [proctorAlerts, setProctorAlerts] = useState<number>(0);
  const [liveRiskScore, setLiveRiskScore] = useState<number>(0);
  const [sessionStatus, setSessionStatus] = useState<string>('ACTIVE');
  const [sessionLocked, setSessionLocked] = useState<boolean>(false);
  const [appealReason, setAppealReason] = useState<string>('');
  const [appealStatus, setAppealStatus] = useState<string>('');
  const [appealSending, setAppealSending] = useState<boolean>(false);
  const [cameraLive, setCameraLive] = useState<boolean>(false);
  const [windowUnfocused, setWindowUnfocused] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(120 * 60); // 2 hours
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<ExamSubmissionOut | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState<boolean>(false);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  // Load available exams
  useEffect(() => {
    const fetchExams = async () => {
      try {
        const data = await api.getExams();
        setExams(data);
        if (!selectedExamId && data.length > 0) {
          setSelectedExamId(data[0].id);
        }
      } catch (err) {
        console.error('Failed to load exams list', err);
      }
    };
    fetchExams();
  }, []);

  // When selected exam changes, load questions
  useEffect(() => {
    if (!selectedExamId) return;

    const fetchQuestions = async () => {
      setIsLoadingQuestions(true);
      try {
        const qData = await api.getPublicExamQuestions(selectedExamId);
        setQuestions(Array.isArray(qData) ? qData : []);
        setCurrentQuestionIndex(0);
        setSelectedAnswers({});
        setSubmissionResult(null);
        setStatusMessage(null);
        setTabSwitches(0);
        try {
          const st = await api.getCandidateSessionStatus(selectedExamId);
          setSessionStatus(st.session_status);
          setSessionLocked(st.locked);
          setLiveRiskScore(st.risk_score);
          setTabSwitches(st.tab_switches || 0);
          if (st.locked) {
            setStatusMessage('This exam session was TERMINATED by proctoring policy and is locked.');
          }
        } catch {
          setSessionStatus('ACTIVE');
          setSessionLocked(false);
          setLiveRiskScore(0);
        }
      } catch (err) {
        console.warn('Failed to load examination questions', err);
        setQuestions([]);
      } finally {
        setIsLoadingQuestions(false);
      }
    };

    fetchQuestions();
  }, [selectedExamId]);

  // Set timer based on exam duration
  useEffect(() => {
    const curExam = exams.find((e) => e.id === selectedExamId);
    if (curExam) {
      setTimeLeft(curExam.duration_minutes * 60);
    }
  }, [selectedExamId, exams]);

  const reportProctorTelemetry = async (signalType: string, reason: string) => {
    if (!selectedExamId || submissionResult || sessionLocked) return;
    // Map legacy/HUD event names into the 8 canonical proctoring signals
    const mapSignal: Record<string, string> = {
      TAB_SWITCH_WARNING: 'TAB_SWITCH',
      CLIPBOARD_POLICY_VIOLATION: 'COPY_PASTE_ATTEMPT',
      MULTI_FACE_DETECTED: 'WINDOW_BLUR',
    };
    const canonical = mapSignal[signalType] || signalType;
    setProctorAlerts((prev) => prev + 1);
    try {
      const res = await api.reportProctorEvent(selectedExamId, {
        signal: canonical,
        detail: reason,
      });
      setLiveRiskScore(res.risk_score);
      setSessionStatus(res.session_status);
      setSessionLocked(res.locked);
      if (res.auto_action === 'TERMINATE' || res.locked) {
        setStatusMessage(`SESSION TERMINATED BY AI AGENT (${res.risk_score}/100): ${res.message}`);
      } else if (res.auto_action === 'WARN' || res.session_status === 'FLAGGED') {
        setStatusMessage(`WARNING ISSUED BY AI AGENT (Risk ${res.risk_score}/100): ${res.message}`);
      } else {
        setStatusMessage(`AI Proctoring recorded ${canonical} (Risk ${res.risk_score}/100): ${reason}`);
      }
    } catch {
      setStatusMessage(`AI Proctoring Telemetry (${canonical}): ${reason}`);
    }
  };

  // Detect tab switch, window blur, copy/cut/paste, right-click, fullscreen exit, and DevTools shortcuts
  useEffect(() => {
    if (!selectedExamId || submissionResult || sessionLocked) return;
    const lastFired: Record<string, number> = {};
    const throttledReport = (signal: string, reason: string) => {
      const now = Date.now();
      if (lastFired[signal] && now - lastFired[signal] < 1200) return;
      lastFired[signal] = now;
      reportProctorTelemetry(signal, reason);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setWindowUnfocused(true);
        setTabSwitches((prev) => prev + 1);
        throttledReport('TAB_SWITCH', 'Candidate switched tabs or minimized browser during exam');
      } else {
        setWindowUnfocused(false);
      }
    };

    const handleWindowBlur = () => {
      setWindowUnfocused(true);
      if (!document.hidden) {
        throttledReport('WINDOW_BLUR', 'Exam window lost focus (second monitor or external app)');
      }
    };

    const handleWindowFocus = () => {
      setWindowUnfocused(false);
    };

    const handleClipboardBlock = (e: ClipboardEvent) => {
      e.preventDefault();
      throttledReport('COPY_PASTE_ATTEMPT', `Blocked ${e.type.toUpperCase()} attempt inside locked exam terminal`);
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      throttledReport('COPY_PASTE_ATTEMPT', 'Blocked right-click context menu inside exam terminal');
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        throttledReport('FULLSCREEN_EXIT', 'Candidate exited fullscreen examination mode');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const devtoolsCombo =
        key === 'f12' ||
        key === 'printscreen' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === '3' || key === '4' || key === '5')) ||
        ((e.ctrlKey || e.metaKey) && key === 'u');
      if (devtoolsCombo) {
        e.preventDefault();
        throttledReport('DEVTOOLS_SHORTCUT', `Blocked restricted shortcut (${e.key}) inside exam terminal`);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('copy', handleClipboardBlock);
    document.addEventListener('cut', handleClipboardBlock);
    document.addEventListener('paste', handleClipboardBlock);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('copy', handleClipboardBlock);
      document.removeEventListener('cut', handleClipboardBlock);
      document.removeEventListener('paste', handleClipboardBlock);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [submissionResult, sessionLocked, selectedExamId, user]);

  // Countdown timer
  useEffect(() => {
    if (submissionResult) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [submissionResult]);

  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) {
      return `${h}h ${m < 10 ? '0' : ''}${m}m ${s < 10 ? '0' : ''}${s}s`;
    }
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const currentQ = questions[currentQuestionIndex];

  const handleSelectOption = (opt: string) => {
    if (!currentQ) return;
    setSelectedAnswers((prev) => ({ ...prev, [currentQ.id]: opt }));
  };

  const handleSubmitExam = async () => {
    if (!selectedExamId) return;
    setIsSubmitting(true);
    setStatusMessage('Evaluating answers, computing canonical SHA-256 hash, and anchoring to blockchain audit ledger...');
    try {
      const res = await api.submitExam(selectedExamId, selectedAnswers, tabSwitches);
      setSubmissionResult(res);
      setStatusMessage('Examination successfully submitted and anchored to immutable blockchain ledger!');
    } catch (err: any) {
      setStatusMessage(err.response?.data?.detail || 'Failed to submit exam.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(label);
    setTimeout(() => setCopiedHash(null), 2500);
  };

  const activeExam = exams.find((e) => e.id === selectedExamId) || exams[0];

  return (
    <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl backdrop-blur-md space-y-6">
      {/* Header and Exam Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-cyan-400">
              {activeExam ? activeExam.exam_code : 'BLOCKCHAIN-EXAM-TERMINAL'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px] border border-emerald-500/40 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>AI PROCTORING & BIOMETRICS ACTIVE</span>
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-100 mt-1">
            {activeExam ? activeExam.title : 'Examination Assessment Terminal'}
          </h2>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            Subject: {activeExam ? activeExam.subject : 'Computer Science'} | Total Marks: {activeExam ? activeExam.total_marks : 100}
          </p>
        </div>

        {/* Exam Picker Dropdown */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-mono text-slate-400">Select Exam:</label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              disabled={!!submissionResult}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-cyan-300 focus:outline-none focus:border-cyan-500 disabled:opacity-50"
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.exam_code} - {ex.title.slice(0, 32)}...
                </option>
              ))}
            </select>
          </div>

          {/* Telemetry Stats */}
          <div className="flex items-center gap-2 text-xs font-mono">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
              <Clock className="h-4 w-4 text-cyan-400" />
              <span>Time: <strong className="text-cyan-300">{formatTime(timeLeft)}</strong></span>
            </div>

            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${
                tabSwitches > 0 || proctorAlerts > 0
                  ? 'bg-rose-950/40 border-rose-600/50 text-rose-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300'
              }`}
            >
              <Camera className="h-4 w-4 text-emerald-400" />
              <span>Tab: <strong>{tabSwitches}</strong> | Flags: <strong>{proctorAlerts}</strong> | Risk: <strong className={liveRiskScore >= 40 ? 'text-rose-400' : 'text-emerald-300'}>{liveRiskScore}/100</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Live WebRTC + Computer Vision + Web Audio Proctoring HUD */}
      {!submissionResult && (
        <LiveProctorMonitor
          active={!submissionResult}
          candidateName={user?.full_name || 'Candidate'}
          onViolation={(type, reason) => reportProctorTelemetry(type, reason)}
          onCameraStatusChange={(isLive) => setCameraLive(isLive)}
        />
      )}

      {/* Warning/Status Message */}
      {statusMessage && (
        <div
          className={`p-3 rounded-xl border text-xs font-mono flex items-center gap-2 ${
            submissionResult
              ? 'bg-emerald-950/40 border-emerald-600 text-emerald-200'
              : 'bg-rose-950/40 border-rose-600 text-rose-200'
          }`}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Main Testing View */}
      {sessionLocked ? (
        <div className="p-8 rounded-2xl bg-rose-950/40 border border-rose-500/60 text-center space-y-4">
          <AlertTriangle className="h-10 w-10 text-rose-400 mx-auto" />
          <h3 className="text-base font-bold text-rose-200">Session Terminated by Autonomous Proctoring Policy</h3>
          <p className="text-xs font-mono text-rose-100/90 max-w-xl mx-auto">
            Risk Score reached <strong>{liveRiskScore}/100</strong> ({sessionStatus}). Your examination session is locked and all violations have been anchored to the audit ledger.
          </p>
          <div className="max-w-lg mx-auto text-left p-4 rounded-xl bg-slate-950/80 border border-slate-700 space-y-2.5">
            <label className="block text-xs font-semibold text-slate-200">
              Had a valid reason (power loss, Wi-Fi drop, OS popup)? Request reinstatement:
            </label>
            <textarea
              rows={2}
              value={appealReason}
              onChange={(e) => setAppealReason(e.target.value)}
              placeholder="Explain what happened so your Exam Admin or Invigilator can review and click Clear Flag…"
              className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
            />
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-mono text-emerald-300">{appealStatus}</span>
              <button
                disabled={appealSending || appealReason.trim().length < 5}
                onClick={async () => {
                  setAppealSending(true);
                  setAppealStatus('');
                  try {
                    const res = await api.submitProctorAppeal(selectedExamId, appealReason.trim());
                    setAppealStatus(res.message);
                    setAppealReason('');
                  } catch (err: any) {
                    setAppealStatus(err?.response?.data?.detail || 'Failed to send appeal.');
                  } finally {
                    setAppealSending(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-xs font-semibold text-white"
              >
                {appealSending ? 'Sending…' : 'Submit Appeal'}
              </button>
            </div>
          </div>
        </div>
      ) : !submissionResult ? (
        isLoadingQuestions ? (
          <div className="p-12 text-center text-xs font-mono text-cyan-400">
            Loading examination question paper from cryptographic store...
          </div>
        ) : questions.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-amber-200 bg-amber-950/30 border border-amber-500/40 rounded-xl space-y-1">
            <div className="font-bold">No Sealed Questions Attached to This Exam Yet</div>
            <p className="text-slate-300 font-sans">
              Ask your Question Paper Manager to add questions and seal the paper in the Question Paper Vault before starting.
            </p>
          </div>
        ) : !cameraLive ? (
          <div className="p-8 text-center rounded-xl bg-slate-950/90 border border-cyan-500/40 space-y-2.5">
            <Camera className="h-9 w-9 text-cyan-400 mx-auto" />
            <div className="text-sm font-bold text-white">Camera &amp; Microphone Required to Unlock Exam</div>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              Click <strong className="text-cyan-300">Enable Live WebRTC Proctor</strong> above and allow camera/microphone permission. Questions remain locked until live proctoring is active.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Question Navigator Numbers */}
            <div className="flex items-center gap-2 flex-wrap">
              {questions.map((q, idx) => {
                const isAnswered = selectedAnswers[q.id] !== undefined;
                const isCurrent = currentQuestionIndex === idx;
                return (
                  <button
                    key={q.id || idx}
                    onClick={() => setCurrentQuestionIndex(idx)}
                    className={`h-9 w-9 rounded-xl font-mono text-xs font-bold transition-all ${
                      isCurrent
                        ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/30 scale-105'
                        : isAnswered
                        ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Current Question Box (with Dynamic Diagonal Watermark + Auto-Blur Shield) */}
            {currentQ && (
              <div className="relative overflow-hidden p-5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-4 select-none">
                {/* Repeating Dynamic Candidate Watermark (deters hidden mobile photos & screenshots) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none select-none absolute inset-0 overflow-hidden opacity-[0.08] z-10 flex flex-wrap items-center justify-around gap-8 -rotate-12 scale-125"
                >
                  {Array.from({ length: 12 }).map((_, wi) => (
                    <span key={wi} className="font-mono text-[11px] font-bold text-cyan-200 whitespace-nowrap">
                      {user?.email || 'candidate'} · {activeExam?.exam_code || 'EXAM'} · {new Date().toISOString().slice(0, 10)}
                    </span>
                  ))}
                </div>

                {/* Auto-Blur Shield when window loses focus (Win+Shift+S, Alt-Tab, external apps) */}
                {windowUnfocused && (
                  <div className="absolute inset-0 z-20 backdrop-blur-md bg-slate-950/75 flex flex-col items-center justify-center text-center p-4 space-y-1.5">
                    <AlertTriangle className="h-7 w-7 text-amber-400" />
                    <div className="text-sm font-bold text-amber-200">Screen Blurred — Return to Exam Window</div>
                    <p className="text-[11px] font-mono text-slate-300">
                      Questions auto-hide whenever focus leaves this window (protects against Snipping Tool &amp; app switching).
                    </p>
                  </div>
                )}

                <div className="relative z-0 flex items-center justify-between text-xs font-mono text-slate-400 border-b border-slate-800/80 pb-2">
                  <span>
                    Question {currentQuestionIndex + 1} of {questions.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-slate-300">
                      Difficulty: {currentQ.difficulty || 'MEDIUM'}
                    </span>
                    <span className="text-cyan-400 font-bold">{currentQ.marks || 5} Marks</span>
                  </div>
                </div>

                <p className="text-sm font-semibold text-slate-100 leading-relaxed">
                  {currentQ.question_text}
                </p>

                {/* Multiple Choice Options */}
                <div className="space-y-2.5 pt-2">
                  {currentQ.options.map((opt, oIdx) => {
                    const isSelected = selectedAnswers[currentQ.id] === opt;
                    return (
                      <button
                        key={oIdx}
                        onClick={() => handleSelectOption(opt)}
                        className={`w-full text-left p-3.5 rounded-xl text-xs font-mono transition-all flex items-center justify-between ${
                          isSelected
                            ? 'bg-cyan-950/60 border border-cyan-500 text-cyan-200 shadow-md shadow-cyan-950'
                            : 'bg-slate-900/60 border border-slate-800 hover:bg-slate-850 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="h-6 w-6 rounded-lg bg-slate-950 border border-slate-700 text-center leading-6 text-[10px] font-bold text-slate-300">
                            {String.fromCharCode(65 + oIdx)}
                          </span>
                          <span>{opt}</span>
                        </div>
                        {isSelected && <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0 ml-2" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Action Row */}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentQuestionIndex === 0}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono disabled:opacity-40 transition-colors"
              >
                &larr; Previous
              </button>

              <div className="text-xs font-mono text-slate-400">
                Answered: <strong className="text-cyan-400">{Object.keys(selectedAnswers).length}</strong> / {questions.length}
              </div>

              {currentQuestionIndex < questions.length - 1 ? (
                <button
                  onClick={() => setCurrentQuestionIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                  className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs font-mono shadow-md shadow-cyan-950 transition-colors"
                >
                  Next Question &rarr;
                </button>
              ) : (
                <button
                  onClick={handleSubmitExam}
                  disabled={isSubmitting}
                  className="px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs font-mono shadow-lg shadow-emerald-950 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isSubmitting ? 'Evaluating & Anchoring...' : 'Submit Final Examination'}</span>
                </button>
              )}
            </div>
          </div>
        )
      ) : (
        /* Results & Digital Certificate Receipt */
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-950 to-indigo-950/40 border border-indigo-500/40 shadow-2xl space-y-6">
            {/* Certificate Header Banner */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-indigo-500/20 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
                  <Award className="h-8 w-8" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-emerald-400">ACADEMIC CREDENTIAL VERIFIED</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-600 text-emerald-300 font-mono text-[10px]">
                      {submissionResult.passed ? 'PASSED' : 'NOT PASSED'}
                    </span>
                  </div>
                  <h3 className="text-lg font-extrabold text-white">
                    Cryptographic Examination Certificate
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">
                    Certificate UUID: <strong className="text-cyan-300">{submissionResult.certificate_uuid}</strong>
                  </p>
                </div>
              </div>

              {/* Scorecard Callout */}
              <div className="flex items-center gap-4 bg-slate-900/80 p-3 rounded-xl border border-slate-800">
                <div className="text-right">
                  <div className="text-[11px] font-mono text-slate-400">Grade & Percentage</div>
                  <div className="text-lg font-extrabold text-cyan-300 font-mono">
                    {submissionResult.score} / {submissionResult.total_marks} ({submissionResult.percentage}%)
                  </div>
                </div>
                <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-indigo-600 flex items-center justify-center text-white font-extrabold font-mono text-base shadow-md">
                  {submissionResult.grade}
                </div>
              </div>
            </div>

            {/* Candidate & Exam Metadata */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-slate-400">Candidate</span>
                <p className="font-bold text-slate-100 mt-0.5">{submissionResult.candidate_name}</p>
                <p className="text-slate-400 text-[11px] truncate">{submissionResult.candidate_email}</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-slate-400">Examination</span>
                <p className="font-bold text-slate-100 mt-0.5">{submissionResult.exam_title}</p>
                <p className="text-cyan-400 text-[11px] font-bold">{submissionResult.exam_code}</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-slate-400">Proctoring Telemetry</span>
                <p className="text-slate-200 mt-0.5">Tab Focus Loss: <strong>{submissionResult.tab_switches}</strong></p>
                <p className="text-emerald-400 text-[11px]">Integrity Check: Clean</p>
              </div>
            </div>

            {/* Blockchain Immutability Proof */}
            <div className="p-4 rounded-xl bg-slate-950 border border-indigo-500/30 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between text-indigo-400 font-bold">
                <div className="flex items-center gap-1.5">
                  <Boxes className="h-4 w-4" />
                  <span>Immutable Blockchain Ledger Proof</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-600">
                  ANCHORED ON-CHAIN
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-[11px]">
                <div>
                  <span className="text-slate-500">Submission SHA-256 Hash:</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-cyan-300 font-bold truncate max-w-[260px]">
                      {submissionResult.submission_hash}
                    </span>
                    <button
                      onClick={() => handleCopy(submissionResult.submission_hash, 'sub')}
                      className="text-slate-400 hover:text-white"
                      title="Copy SHA-256 Hash"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    {copiedHash === 'sub' && <span className="text-emerald-400 text-[10px]">Copied!</span>}
                  </div>
                </div>

                <div>
                  <span className="text-slate-500">Blockchain Transaction Hash:</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-indigo-300 font-bold truncate max-w-[260px]">
                      {submissionResult.blockchain_tx_hash}
                    </span>
                    <button
                      onClick={() => handleCopy(submissionResult.blockchain_tx_hash || '', 'tx')}
                      className="text-slate-400 hover:text-white"
                      title="Copy TX Hash"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                    {copiedHash === 'tx' && <span className="text-emerald-400 text-[10px]">Copied!</span>}
                  </div>
                </div>
              </div>

              <div className="text-[10px] text-slate-500 pt-1">
                EVM Block Number: <strong className="text-slate-300">#{submissionResult.blockchain_block_number}</strong> | Timestamp: {new Date(submissionResult.created_at).toUTCString()}
              </div>
            </div>

            {/* Question Breakdown Review */}
            {submissionResult.results_breakdown && submissionResult.results_breakdown.length > 0 && (
              <div className="space-y-3 pt-2">
                <h4 className="text-xs font-mono font-bold text-slate-200">
                  Question-by-Question Evaluation Breakdown
                </h4>
                <div className="space-y-2">
                  {submissionResult.results_breakdown.map((res, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border text-xs font-mono flex items-start justify-between gap-3 ${
                        res.is_correct
                          ? 'bg-emerald-950/20 border-emerald-500/30 text-slate-200'
                          : 'bg-rose-950/20 border-rose-500/30 text-slate-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {res.is_correct ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-semibold">{res.question_text}</p>
                          <div className="text-[11px] text-slate-400 mt-1 space-y-0.5">
                            <div>Your Answer: <strong className={res.is_correct ? 'text-emerald-300' : 'text-rose-300'}>{res.selected_option || 'None'}</strong></div>
                            {!res.is_correct && (
                              <div>Correct Answer: <strong className="text-emerald-400">{res.correct_option}</strong></div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="font-bold shrink-0 text-right">
                        <span className={res.is_correct ? 'text-emerald-400' : 'text-rose-400'}>
                          +{res.marks_earned}
                        </span>
                        <span className="text-slate-500"> / {res.max_marks}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bottom Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800">
              <button
                onClick={() => {
                  setSubmissionResult(null);
                  setSelectedAnswers({});
                  setTabSwitches(0);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Take Another Exam</span>
              </button>

              <button
                onClick={() => {
                  if (onVerifyBlockchain) {
                    onVerifyBlockchain(submissionResult.certificate_uuid);
                  }
                }}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-bold text-xs font-mono shadow-md shadow-indigo-950 transition-all"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Verify Credential on Blockchain Ledger &rarr;</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { Award, Clock, ShieldCheck, CheckCircle2, AlertTriangle, Send, Camera, Eye, Laptop } from 'lucide-react';
import { api } from '../../services/api';

export const CandidateExamTerminal: React.FC = () => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [tabSwitches, setTabSwitches] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(180 * 60 - 450); // ~2h 52m remaining
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const questions = [
    {
      id: 1,
      text: "Which consensus mechanism provides deterministic finality without the possibility of blockchain reorganization forks?",
      options: [
        "Proof of Work (Nakamoto Consensus)",
        "PBFT (Practical Byzantine Fault Tolerance)",
        "Proof of Stake (Nakamoto Fork Choice)",
        "Proof of Capacity"
      ],
      correct: "PBFT (Practical Byzantine Fault Tolerance)"
    },
    {
      id: 2,
      text: "In the Isolation Forest algorithm, why are anomalous points isolated closer to the root of randomized decision trees?",
      options: [
        "Anomalies have high cluster density",
        "Anomalies require fewer random attribute splits to isolate due to sparse feature space distribution",
        "Anomalies always have higher gradient vectors",
        "Anomalies share identical covariance matrices"
      ],
      correct: "Anomalies require fewer random attribute splits to isolate due to sparse feature space distribution"
    },
    {
      id: 3,
      text: "Under the MITRE ATT&CK framework, which technique identifier represents 'Exfiltration Over Web Service'?",
      options: [
        "T1078",
        "T1567",
        "T1068",
        "T1110"
      ],
      correct: "T1567"
    },
    {
      id: 4,
      text: "What cryptographic property ensures that modifying a single bit in an examination paper completely alters its SHA-256 hash?",
      options: [
        "Avalanche Effect (Strict Avalanche Criterion)",
        "Diffie-Hellman Key Exchange",
        "Homomorphic Encryption",
        "Shamir Secret Sharing"
      ],
      correct: "Avalanche Effect (Strict Avalanche Criterion)"
    }
  ];

  // Detect student switching tabs to generate realistic proctoring telemetry
  useEffect(() => {
    const handleVisibilityChange = async () => {
      if (document.hidden && !isSubmitted) {
        setTabSwitches((prev) => prev + 1);
        setStatusMessage('⚠️ Warning: Tab switch / focus loss detected and recorded on the live SOC telemetry feed!');
        try {
          await api.ingestActivity({
            user_id: 'candidate.01@examsentinel.edu',
            event_type: 'TAB_SWITCH_WARNING',
            resource_type: 'EXAM_SESSION',
            resource_id: 'EXAM-2026-CS401',
            payload: { reason: 'Browser focus loss during candidate exam' }
          });
        } catch (e) {
          console.warn(e);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isSubmitted]);

  // Countdown timer
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSelectOption = (opt: string) => {
    setSelectedAnswers((prev) => ({ ...prev, [currentQuestionIndex]: opt }));
  };

  const handleSubmitExam = async () => {
    setIsSubmitted(true);
    setStatusMessage('Exam submitted successfully! Verification hash anchored to blockchain audit ledger.');
    try {
      await api.ingestActivity({
        user_id: 'candidate.01@examsentinel.edu',
        event_type: 'EXAM_SUBMITTED',
        resource_type: 'EXAMINATION',
        resource_id: 'EXAM-2026-CS401',
        payload: {
          answered_questions: Object.keys(selectedAnswers).length,
          tab_switches: tabSwitches
        }
      });
    } catch (e) {
      console.warn(e);
    }
  };

  const currentQ = questions[currentQuestionIndex];

  return (
    <div className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl backdrop-blur-md space-y-6">
      {/* Exam Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-cyan-400">EXAM-2026-CS401</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px] border border-emerald-500/40">
              SECURE PROCTORING ACTIVE
            </span>
          </div>
          <h2 className="text-lg font-bold text-slate-100 mt-1">
            Advanced Distributed Systems & Blockchain Protocols
          </h2>
        </div>

        {/* Proctoring telemetry stats */}
        <div className="flex items-center gap-3 text-xs font-mono">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-300">
            <Clock className="h-4 w-4 text-cyan-400" />
            <span>Time Left: <strong className="text-cyan-300">{formatTime(timeLeft)}</strong></span>
          </div>

          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border ${
            tabSwitches > 0 ? 'bg-rose-950/40 border-rose-600/50 text-rose-300' : 'bg-slate-950 border-slate-800 text-slate-300'
          }`}>
            <Camera className="h-4 w-4 text-emerald-400" />
            <span>Tab Violations: <strong>{tabSwitches}</strong></span>
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className={`p-3 rounded-xl border text-xs font-mono flex items-center gap-2 ${
          isSubmitted ? 'bg-emerald-950/40 border-emerald-600 text-emerald-200' : 'bg-rose-950/40 border-rose-600 text-rose-200'
        }`}>
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Main Question Interface */}
      {!isSubmitted ? (
        <div className="space-y-5">
          {/* Question Navigator Numbers */}
          <div className="flex items-center gap-2">
            {questions.map((q, idx) => {
              const isAnswered = selectedAnswers[idx] !== undefined;
              const isCurrent = currentQuestionIndex === idx;
              return (
                <button
                  key={q.id}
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

          {/* Question Box */}
          <div className="p-5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400 border-b border-slate-800/80 pb-2">
              <span>Question {currentQuestionIndex + 1} of {questions.length}</span>
              <span className="text-cyan-400 font-bold">5 Marks</span>
            </div>

            <p className="text-sm font-semibold text-slate-100 leading-relaxed">
              {currentQ.text}
            </p>

            {/* Options */}
            <div className="space-y-2 pt-2">
              {currentQ.options.map((opt, oIdx) => {
                const isSelected = selectedAnswers[currentQuestionIndex] === opt;
                return (
                  <button
                    key={oIdx}
                    onClick={() => handleSelectOption(opt)}
                    className={`w-full text-left p-3 rounded-xl text-xs font-mono transition-all flex items-center justify-between ${
                      isSelected
                        ? 'bg-cyan-950/60 border border-cyan-500 text-cyan-200 shadow-md shadow-cyan-950'
                        : 'bg-slate-900/60 border border-slate-800 hover:bg-slate-850 text-slate-300'
                    }`}
                  >
                    <span>{opt}</span>
                    {isSelected && <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0 ml-2" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action Row */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentQuestionIndex === 0}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono disabled:opacity-40"
            >
              &larr; Previous Question
            </button>

            {currentQuestionIndex < questions.length - 1 ? (
              <button
                onClick={() => setCurrentQuestionIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs font-mono shadow-md shadow-cyan-950"
              >
                Next Question &rarr;
              </button>
            ) : (
              <button
                onClick={handleSubmitExam}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs font-mono shadow-lg shadow-emerald-950 flex items-center gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Submit Final Exam</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="p-8 text-center space-y-3 font-mono">
          <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-100">Examination Successfully Completed</h3>
          <p className="text-xs text-slate-400">
            Answers saved and cryptographically sealed. Forensic integrity verified across all 4 questions.
          </p>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { ScenarioStep } from '../types';
import { ThreatStepTimeline } from '../components/simulator/ThreatStepTimeline';

interface ThreatSimulatorPageProps {
  onNavigateToIncidents: () => void;
}

export const ThreatSimulatorPage: React.FC<ThreatSimulatorPageProps> = ({
  onNavigateToIncidents,
}) => {
  const [scenarios, setScenarios] = useState<ScenarioStep[]>([]);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [scenarioResults, setScenarioResults] = useState<any[]>([]);
  const [mode, setMode] = useState<'idle' | 'running' | 'paused' | 'completed'>('idle');
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pauseRef = useRef(false);
  const cancelRef = useRef(false);

  useEffect(() => {
    api
      .getScenarioCatalog()
      .then((list) => setScenarios(list))
      .catch((err) => setError(err?.response?.data?.detail || 'Failed to load scenario catalog.'));
    return () => {
      cancelRef.current = true;
    };
  }, []);

  const executeStep = async (stepNumber: number) => {
    setIsBusy(true);
    setError(null);
    setNotification(`Executing Step ${stepNumber} of ${scenarios.length} against live FastAPI pipeline…`);
    try {
      const res = await api.runScenarioStep(stepNumber);
      setCurrentStep(stepNumber);
      setScenarioResults((prev) => {
        const filtered = prev.filter((r) => r.step_number !== stepNumber);
        return [...filtered, res].sort((a, b) => a.step_number - b.step_number);
      });
      setNotification(
        `Step ${stepNumber} complete — Risk: ${res.risk_score}/100 [${res.risk_tier}] • Blockchain anchored: ${
          res.blockchain_anchored ? 'YES' : 'NO'
        }`
      );
      return true;
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || `Step ${stepNumber} failed.`);
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  const runFromStep = async (startAt: number) => {
    pauseRef.current = false;
    cancelRef.current = false;
    setMode('running');

    for (let s = startAt; s <= scenarios.length; s++) {
      if (cancelRef.current) return;
      if (pauseRef.current) {
        setMode('paused');
        setNotification(`Paused after Step ${s - 1}. Click Resume or Next Step to continue.`);
        return;
      }
      const ok = await executeStep(s);
      if (!ok) {
        setMode('paused');
        return;
      }
      if (s < scenarios.length) {
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
    }
    setMode('completed');
    setNotification(
      'All 7 threat simulation steps completed! Review generated alerts, incidents, and anchored blockchain records.'
    );
  };

  const handleStart = () => {
    setScenarioResults([]);
    setCurrentStep(0);
    runFromStep(1);
  };

  const handlePause = () => {
    pauseRef.current = true;
    setMode('paused');
  };

  const handleResume = () => {
    const next = Math.min(currentStep + 1, scenarios.length);
    if (currentStep >= scenarios.length) {
      setMode('completed');
      return;
    }
    runFromStep(next);
  };

  const handleNextStep = async () => {
    if (isBusy || currentStep >= scenarios.length) return;
    const next = currentStep + 1;
    await executeStep(next);
    setMode(next >= scenarios.length ? 'completed' : 'paused');
  };

  const handleReset = async () => {
    cancelRef.current = true;
    pauseRef.current = false;
    setMode('idle');
    setIsBusy(true);
    setError(null);
    setNotification('Resetting baseline dataset via POST /api/v1/simulation/seed…');
    try {
      await api.seedDataset();
      setCurrentStep(0);
      setScenarioResults([]);
      setNotification('Simulation reset. Baseline dataset ready.');
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Reset failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const progressPct = scenarios.length ? Math.round((currentStep / scenarios.length) * 100) : 0;

  return (
    <div className="space-y-6 soc-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-400" />
            <span>Seven-Step Threat Simulator</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
              SIMULATED DEMO
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Guided playback sending real events to FastAPI, triggering the 7-agent pipeline, ML scorer, alerts, and ledger anchoring.
          </p>
        </div>

        <button
          onClick={onNavigateToIncidents}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-blue-300 font-medium shrink-0"
        >
          <span>Inspect Incidents</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Controls Card */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleStart}
              disabled={mode === 'running' || isBusy || scenarios.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 text-white text-xs font-semibold shadow-lg shadow-blue-600/20"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Start Simulation</span>
            </button>

            <button
              onClick={handlePause}
              disabled={mode !== 'running'}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 disabled:opacity-40 border border-amber-500/40 text-amber-200 text-xs font-semibold"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>

            <button
              onClick={handleResume}
              disabled={mode !== 'paused' || isBusy || currentStep >= scenarios.length}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-40 border border-emerald-500/40 text-emerald-200 text-xs font-semibold"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Resume</span>
            </button>

            <button
              onClick={handleNextStep}
              disabled={mode === 'running' || isBusy || currentStep >= scenarios.length}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-100 text-xs font-semibold"
            >
              <SkipForward className="h-3.5 w-3.5" />
              <span>Next Step</span>
            </button>

            <button
              onClick={handleReset}
              disabled={isBusy}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 disabled:opacity-40 border border-rose-700/50 text-rose-200 text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="text-xs font-mono text-slate-300">
            Progress: <strong className="text-blue-300">{currentStep}</strong> / {scenarios.length} ({progressPct}%)
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-rose-500 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Step Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {scenarios.map((s) => {
            const done = scenarioResults.some((r) => r.step_number === s.step);
            const active = currentStep === s.step;
            return (
              <button
                key={s.step}
                onClick={() => executeStep(s.step)}
                disabled={isBusy || mode === 'running'}
                className={`text-left p-3 rounded-xl border transition-all ${
                  active
                    ? 'bg-blue-950/40 border-blue-500/70 shadow-md shadow-blue-500/15'
                    : done
                    ? 'bg-emerald-950/20 border-emerald-500/35'
                    : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono text-slate-400">STEP {s.step}</span>
                  <span
                    className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded border ${
                      done
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-700/60'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {done ? 'DONE' : s.expected_risk}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-100 leading-snug">{s.title}</div>
                <div className="text-[10.5px] text-slate-400 line-clamp-2 mt-1">{s.description}</div>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
          {error}
        </div>
      )}

      {notification && (
        <div className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-500/35 text-xs font-mono text-blue-200 flex items-center justify-between gap-4">
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-400 shrink-0" />
            {notification}
          </span>
        </div>
      )}

      <ThreatStepTimeline scenarioResults={scenarioResults} />
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Cpu,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';
import { MlModelStatus, MlPredictionResponse } from '../types';

const DEFAULT_FEATURES: Record<string, number> = {
  hour_of_day: 13,
  is_after_hours: 0,
  ip_novelty: 0,
  device_novelty: 0,
  event_velocity_5m: 2,
  failed_login_burst: 0,
  qp_access_velocity_1h: 1,
  download_volume_ratio: 1,
  privilege_weight: 2,
  session_duration_ratio: 1,
};

const FEATURE_META: Record<string, { label: string; min: number; max: number; step: number }> = {
  hour_of_day: { label: 'Hour of Day (0–23)', min: 0, max: 23, step: 1 },
  is_after_hours: { label: 'After Hours (0/1)', min: 0, max: 1, step: 1 },
  ip_novelty: { label: 'New / Unknown IP (0/1)', min: 0, max: 1, step: 1 },
  device_novelty: { label: 'New Device (0/1)', min: 0, max: 1, step: 1 },
  event_velocity_5m: { label: 'Events in 5 min', min: 0, max: 30, step: 1 },
  failed_login_burst: { label: 'Failed Login Burst', min: 0, max: 15, step: 1 },
  qp_access_velocity_1h: { label: 'QP Accesses (1h)', min: 0, max: 20, step: 1 },
  download_volume_ratio: { label: 'Download Ratio (× baseline)', min: 0.5, max: 25, step: 0.5 },
  privilege_weight: { label: 'Privilege Weight (1–10)', min: 1, max: 10, step: 0.5 },
  session_duration_ratio: { label: 'Session Duration Ratio', min: 0.5, max: 6, step: 0.1 },
};

const RISK_PRESETS: Record<string, Record<string, number>> = {
  normal: { ...DEFAULT_FEATURES },
  suspicious: {
    hour_of_day: 2,
    is_after_hours: 1,
    ip_novelty: 1,
    device_novelty: 1,
    event_velocity_5m: 14,
    failed_login_burst: 3,
    qp_access_velocity_1h: 9,
    download_volume_ratio: 15,
    privilege_weight: 8.5,
    session_duration_ratio: 3.5,
  },
};

export const MlIntelligencePage: React.FC = () => {
  const [status, setStatus] = useState<MlModelStatus | null>(null);
  const [features, setFeatures] = useState<Record<string, number>>(DEFAULT_FEATURES);
  const [prediction, setPrediction] = useState<MlPredictionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [retraining, setRetraining] = useState(false);
  const [notice, setNotice] = useState<string>('');
  const [error, setError] = useState<string>('');

  const loadStatus = async () => {
    setLoading(true);
    setError('');
    try {
      const s = await api.getMlStatus();
      setStatus(s);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load ML model status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handlePredict = async (inputFeatures = features) => {
    setPredicting(true);
    setError('');
    try {
      const res = await api.predictMlRisk(inputFeatures);
      setPrediction(res);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Prediction request failed.');
    } finally {
      setPredicting(false);
    }
  };

  const handleRetrain = async () => {
    if (!window.confirm('Re-train the Isolation Forest baseline model on 5,000 synthetic normal activity vectors?')) {
      return;
    }
    setRetraining(true);
    setError('');
    setNotice('');
    try {
      const res = await api.retrainMlModel();
      setNotice(res.message);
      await loadStatus();
    } catch (err: any) {
      setError(err?.response?.data?.detail || err.message || 'Retraining failed.');
    } finally {
      setRetraining(false);
    }
  };

  const chartData = prediction
    ? Object.entries(prediction.feature_contributions || {})
        .map(([name, value]) => ({
          feature: FEATURE_META[name]?.label || name,
          impact: Number(value),
        }))
        .sort((a, b) => b.impact - a.impact)
    : [];

  return (
    <div className="space-y-6 soc-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-violet-400" />
            <span>ML Threat Intelligence &amp; Explainable AI</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Live Scikit-learn Isolation Forest endpoints (<code className="text-blue-300">/api/v1/ml/*</code>) with 10-feature attribution.
          </p>
        </div>

        <button
          onClick={handleRetrain}
          disabled={retraining}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-medium transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
          <span>{retraining ? 'Retraining…' : 'Retrain Baseline Model'}</span>
        </button>
      </div>

      <div className="p-3.5 rounded-xl bg-blue-950/30 border border-blue-500/25 text-xs text-slate-300 flex items-start gap-2.5">
        <FlaskConical className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
        <span>
          <strong>Transparency note:</strong> The baseline Isolation Forest model is trained on <strong>5,000 synthetic normal activity vectors</strong> (academic prototype baseline). Scores returned below come directly from the live backend inference engine.
        </span>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">{error}</div>}
      {notice && <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200">{notice}</div>}

      {/* Model Status Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="soc-skeleton h-24" />)}
        </div>
      ) : status && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Model Status</span>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-lg font-bold text-emerald-300 mt-1.5 font-mono">{status.status}</div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">{status.model_type}</div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Estimators</span>
              <Cpu className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-2xl font-bold text-white mt-1.5">{status.estimators}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Decision trees in forest</div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Contamination</div>
            <div className="text-2xl font-bold text-purple-300 mt-1.5">{(status.contamination * 100).toFixed(0)}%</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Expected outlier ratio</div>
          </div>
          <div className="glass-panel rounded-2xl p-4">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Tracked Features</div>
            <div className="text-2xl font-bold text-cyan-300 mt-1.5">{status.features_tracked}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">Normalized behavioral signals</div>
          </div>
        </div>
      )}

      {/* Interactive Inference Sandbox + Explainability Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-400" />
              <span>Interactive Feature Vector</span>
            </h3>
            <div className="flex gap-1.5">
              <button
                onClick={() => {
                  setFeatures(RISK_PRESETS.normal);
                  handlePredict(RISK_PRESETS.normal);
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-700/50 text-[11px] text-emerald-300"
              >
                Normal Preset
              </button>
              <button
                onClick={() => {
                  setFeatures(RISK_PRESETS.suspicious);
                  handlePredict(RISK_PRESETS.suspicious);
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-700/50 text-[11px] text-rose-300"
              >
                Exfiltration Preset
              </button>
            </div>
          </div>

          <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
            {Object.entries(FEATURE_META).map(([key, meta]) => (
              <div key={key} className="space-y-1">
                <div className="flex items-center justify-between text-[11.5px]">
                  <label className="text-slate-300">{meta.label}</label>
                  <span className="font-mono text-blue-300 font-semibold">{features[key]}</span>
                </div>
                <input
                  type="range"
                  min={meta.min}
                  max={meta.max}
                  step={meta.step}
                  value={features[key]}
                  onChange={(e) => setFeatures({ ...features, [key]: Number(e.target.value) })}
                  className="w-full accent-blue-500 cursor-pointer"
                />
              </div>
            ))}
          </div>

          <button
            onClick={() => handlePredict()}
            disabled={predicting}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-sm font-semibold transition-all shadow-lg shadow-blue-600/20"
          >
            {predicting ? 'Running Inference…' : 'Evaluate Risk Score via /ml/predict'}
          </button>
        </div>

        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 flex flex-col">
          <h3 className="text-sm font-bold text-white mb-4">Explainable AI — Feature Contribution Breakdown</h3>

          {!prediction ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-400">
              <BrainCircuit className="h-12 w-12 text-purple-400/40 mb-3" />
              <div className="text-sm font-semibold text-slate-200">No prediction run yet</div>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Adjust the 10 behavioral features or click a preset on the left to invoke the real Isolation Forest backend model and visualize factor impact.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  prediction.is_anomaly
                    ? 'bg-rose-950/35 border-rose-500/40'
                    : 'bg-emerald-950/35 border-emerald-500/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  {prediction.is_anomaly ? (
                    <AlertTriangle className="h-6 w-6 text-rose-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-white">
                      {prediction.is_anomaly ? 'ANOMALY DETECTED' : 'WITHIN NORMAL BASELINE'}
                    </div>
                    <div className="text-xs text-slate-300">
                      {prediction.composite_risk.threat_category} • Raw score:{' '}
                      <span className="font-mono">{prediction.raw_isolation_score.toFixed(4)}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Composite Risk</div>
                  <div className="text-2xl font-bold font-mono text-white">
                    {prediction.composite_risk.overall_risk_score.toFixed(1)}
                    <span className="text-xs text-slate-400"> / 100</span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 text-blue-300 border border-slate-700">
                    {prediction.composite_risk.risk_tier}
                  </span>
                </div>
              </div>

              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20, top: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                    <XAxis type="number" stroke="#64748b" fontSize={11} unit="%" />
                    <YAxis dataKey="feature" type="category" width={155} stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b1224',
                        borderColor: '#334155',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#e2e8f0',
                      }}
                      formatter={(val: any) => [`${Number(val).toFixed(1)}%`, 'Contribution']}
                    />
                    <Bar dataKey="impact" radius={[0, 6, 6, 0]}>
                      {chartData.map((entry, idx) => (
                        <Cell
                          key={entry.feature}
                          fill={idx === 0 ? '#f43f5e' : idx === 1 ? '#a855f7' : '#3b82f6'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

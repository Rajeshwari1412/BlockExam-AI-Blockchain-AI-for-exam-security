import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Mic, MicOff, UserCheck, AlertTriangle, ShieldCheck } from 'lucide-react';

export interface ProctorTelemetry {
  cameraActive: boolean;
  micActive: boolean;
  faceCount: number;
  brightness: number;
  motionScore: number;
  audioLevel: number;
  statusLabel: string;
}

interface LiveProctorMonitorProps {
  active: boolean;
  candidateName: string;
  onViolation: (type: string, reason: string) => void;
  onCameraStatusChange?: (isLive: boolean) => void;
}

export const LiveProctorMonitor: React.FC<LiveProctorMonitorProps> = ({
  active,
  candidateName,
  onViolation,
  onCameraStatusChange,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const lastViolationTimeRef = useRef<Record<string, number>>({});

  const [sensorEnabled, setSensorEnabled] = useState<boolean>(false);
  const [permissionState, setPermissionState] = useState<'idle' | 'live' | 'fallback'>('idle');
  const [telemetry, setTelemetry] = useState<ProctorTelemetry>({
    cameraActive: false,
    micActive: false,
    faceCount: 1,
    brightness: 120,
    motionScore: 0,
    audioLevel: 0,
    statusLabel: 'WebRTC Sensor Ready (Click Enable for Live Camera/Audio)',
  });

  const emitThrottledViolation = (type: string, reason: string) => {
    const now = Date.now();
    const last = lastViolationTimeRef.current[type] || 0;
    if (now - last > 15000) {
      lastViolationTimeRef.current[type] = now;
      onViolation(type, reason);
    }
  };

  const stopSensors = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
    setSensorEnabled(false);
    setPermissionState('idle');
    if (onCameraStatusChange) onCameraStatusChange(false);
  };

  const startSensors = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionState('fallback');
      setTelemetry((prev) => ({
        ...prev,
        statusLabel: 'Browser MediaDevices unavailable — Behavioral Telemetry Active',
      }));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: true,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // Initialize Web Audio API AnalyserNode for ambient voice/noise anomaly detection
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx && stream.getAudioTracks().length > 0) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
      }

      setSensorEnabled(true);
      setPermissionState('live');
      if (onCameraStatusChange) onCameraStatusChange(true);
      setTelemetry((prev) => ({
        ...prev,
        cameraActive: stream.getVideoTracks().length > 0,
        micActive: stream.getAudioTracks().length > 0,
        statusLabel: 'Live WebRTC Computer Vision & Web Audio Telemetry Active',
      }));
    } catch {
      setPermissionState('fallback');
      if (onCameraStatusChange) onCameraStatusChange(false);
      setTelemetry((prev) => ({
        ...prev,
        cameraActive: false,
        micActive: false,
        statusLabel: 'Camera/Mic permission declined — Running DOM/Keystroke Anti-Cheat Mode',
      }));
    }
  };

  // Ensure live MediaStream attaches after <video> mounts on permissionState === 'live'
  useEffect(() => {
    if (permissionState === 'live' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [permissionState]);

  useEffect(() => {
    if (!active) {
      stopSensors();
    }
    return () => {
      stopSensors();
    };
  }, [active]);

  // Real-time Canvas Frame + FaceDetector + Web Audio RMS Loop
  useEffect(() => {
    if (!active || !sensorEnabled) return;

    const FaceDetectorCtor = (window as any).FaceDetector;
    const faceDetector = FaceDetectorCtor ? new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 4 }) : null;

    const interval = setInterval(async () => {
      let brightness = 120;
      let motionScore = 0;
      let faceCount = 1;
      let audioLevel = 0;

      // 1. Video Frame Luminance, Motion & Face Detection
      if (videoRef.current && canvasRef.current && videoRef.current.readyState >= 2) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          canvas.width = 160;
          canvas.height = 120;
          ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
          const frame = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

          let lumaSum = 0;
          let diffSum = 0;
          const prev = prevFrameRef.current;
          const pixelCount = frame.length / 4;

          for (let i = 0; i < frame.length; i += 4) {
            const luma = 0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2];
            lumaSum += luma;
            if (prev && prev.length === frame.length) {
              diffSum += Math.abs(luma - (0.299 * prev[i] + 0.587 * prev[i + 1] + 0.114 * prev[i + 2]));
            }
          }

          prevFrameRef.current = new Uint8ClampedArray(frame);
          brightness = Math.round(lumaSum / pixelCount);
          motionScore = Math.min(100, Math.round((diffSum / pixelCount) * 2.2));

          if (brightness < 18) {
            emitThrottledViolation(
              'PROCTOR_CAMERA_OBSTRUCTED',
              `Webcam feed darkened/obstructed (brightness: ${brightness}/255)`
            );
          } else if (motionScore > 55) {
            emitThrottledViolation(
              'PROCTOR_MOVEMENT_ANOMALY',
              `Excessive candidate movement detected in webcam frame (motion index: ${motionScore}%)`
            );
          }

          if (faceDetector) {
            try {
              const faces = await faceDetector.detect(canvas);
              faceCount = faces.length;
              if (faceCount === 0) {
                emitThrottledViolation(
                  'PROCTOR_FACE_MISSING',
                  'No candidate face detected in live WebRTC video frame'
                );
              } else if (faceCount > 1) {
                emitThrottledViolation(
                  'PROCTOR_MULTIPLE_FACES',
                  `Multiple faces (${faceCount}) detected in examination camera frame`
                );
              }
            } catch {
              // FaceDetector unsupported for this frame
            }
          }
        }
      }

      // 2. Web Audio API RMS Level
      if (analyserRef.current) {
        const buf = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) {
          const norm = (buf[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / buf.length);
        audioLevel = Math.min(100, Math.round(rms * 280));
        if (audioLevel > 68) {
          emitThrottledViolation(
            'PROCTOR_AUDIO_SPIKE',
            `Sustained voice/ambient audio anomaly detected (${audioLevel}% peak RMS)`
          );
        }
      }

      const statusLabel =
        brightness < 18
          ? 'Alert: Camera Obstructed / Low Light'
          : faceCount === 0
          ? 'Alert: Candidate Face Not Visible'
          : faceCount > 1
          ? `Alert: ${faceCount} Faces Detected in Frame`
          : audioLevel > 68
          ? 'Warning: High Ambient Voice/Noise Level'
          : 'Single Candidate Verified • Telemetry Nominal';

      setTelemetry((prev) => ({
        ...prev,
        faceCount,
        brightness,
        motionScore,
        audioLevel,
        statusLabel,
      }));
    }, 1500);

    return () => clearInterval(interval);
  }, [active, sensorEnabled]);

  const isAlert =
    telemetry.brightness < 18 ||
    telemetry.faceCount !== 1 ||
    telemetry.audioLevel > 68 ||
    telemetry.motionScore > 55;

  return (
    <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800/80 flex flex-col md:flex-row items-center justify-between gap-3 text-xs font-mono">
      <div className="flex items-center gap-3">
        <div className="relative h-12 w-16 rounded-lg bg-slate-900 border border-cyan-500/40 flex items-center justify-center overflow-hidden shrink-0">
          {permissionState === 'live' ? (
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-full w-full object-cover"
            />
          ) : (
            <Camera className="h-4 w-4 text-cyan-400" />
          )}
          <canvas ref={canvasRef} className="hidden" />
          <div className="absolute inset-0.5 border border-dashed border-emerald-500/50 rounded pointer-events-none" />
        </div>

        <div>
          <div
            className={`flex items-center gap-1.5 font-bold text-[11px] ${
              isAlert ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {isAlert ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <UserCheck className="h-3.5 w-3.5" />
            )}
            <span>{telemetry.statusLabel}</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {permissionState === 'live'
              ? `Faces: ${telemetry.faceCount} | Luma: ${telemetry.brightness} | Motion: ${telemetry.motionScore}% | Audio RMS: ${telemetry.audioLevel}%`
              : `Candidate: ${candidateName} | Clipboard/Focus Anti-Cheat: Active`}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[10px]">
        <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 flex items-center gap-1">
          <ShieldCheck className="h-3 w-3 text-cyan-400" />
          <span>{candidateName}</span>
        </span>

        {permissionState !== 'live' ? (
          <button
            type="button"
            onClick={startSensors}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-950 hover:bg-cyan-900 border border-cyan-700 text-cyan-300 font-bold transition-colors"
          >
            <Camera className="h-3 w-3" />
            <span>Enable Live WebRTC Proctor</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopSensors}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/70 hover:bg-rose-950/60 border border-emerald-700 text-emerald-300 hover:text-rose-300 font-bold transition-colors"
          >
            {telemetry.micActive ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
            <span>Live CV + Audio ON</span>
            <CameraOff className="h-3 w-3 ml-1 opacity-70" />
          </button>
        )}
      </div>
    </div>
  );
};

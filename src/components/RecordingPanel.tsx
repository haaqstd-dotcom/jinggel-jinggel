import { Sparkles } from './Deco';
import { Circle, Film, Play, Square, Pause, Trash2, Wand2 } from 'lucide-react';
import { AutoBouncePattern, RecordingResult } from '../types';

interface RecordingPanelProps {
  autoBounce: boolean;
  autoBouncePattern: AutoBouncePattern;
  autoBounceProgress: number;
  autoBounceBeatLabel: string;
  onToggleAutoBounce: () => void;
  onChangePattern: (pattern: AutoBouncePattern) => void;
  isRecording: boolean;
  recordingElapsedMs: number;
  maxRecordingMs: number;
  recordingResult: RecordingResult | null;
  recordingError: string | null;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onQuickRecordAutoBounce: () => void;
  onClearRecording: () => void;
  onGoToExport: () => void;
}

const PATTERNS: Array<{ id: AutoBouncePattern; label: string }> = [
  { id: 'alternating', label: 'Bergantian' },
  { id: 'double', label: 'Dua Pipi' },
  { id: 'playful', label: 'Joget' },
];

export function RecordingPanel({
  autoBounce,
  autoBouncePattern,
  autoBounceProgress,
  autoBounceBeatLabel,
  onToggleAutoBounce,
  onChangePattern,
  isRecording,
  recordingElapsedMs,
  maxRecordingMs,
  recordingResult,
  recordingError,
  onStartRecording,
  onStopRecording,
  onQuickRecordAutoBounce,
  onClearRecording,
  onGoToExport,
}: RecordingPanelProps) {
  const secStr = (recordingElapsedMs / 1000).toFixed(1);
  const maxSecStr = (maxRecordingMs / 1000).toFixed(0);
  const recPct = Math.min(100, (recordingElapsedMs / maxRecordingMs) * 100);

  return (
    <div className="panel-section">
      {/* Auto Bounce controls */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">
            <Sparkles size={15} aria-hidden="true" />
            Auto Bounce
          </span>
          <span className={`status-badge ${autoBounce ? 'status-badge-live' : ''}`}>
            {autoBounce ? 'Aktif' : 'Standby'}
          </span>
        </div>

        <p className="panel-desc">
          Putar animasi pipi elastis otomatis tanpa menarik manual. Cocok buat direkam jadi GIF/MP4!
        </p>

        <div className="pattern-pills" role="radiogroup" aria-label="Pola animasi auto bounce">
          {PATTERNS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={autoBouncePattern === p.id}
              className={`pattern-pill ${autoBouncePattern === p.id ? 'pattern-pill-active' : ''}`}
              onClick={() => onChangePattern(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`primary-cta-btn ${autoBounce ? 'primary-cta-btn-stop' : ''}`}
          onClick={onToggleAutoBounce}
        >
          {autoBounce ? (
            <>
              <Pause size={17} aria-hidden="true" />
              <span>Hentikan Auto Bounce</span>
            </>
          ) : (
            <>
              <Play size={17} aria-hidden="true" />
              <span>Mulai Auto Bounce</span>
            </>
          )}
        </button>

        {/* Simple timeline phase indicator */}
        <div className="timeline-box" aria-live="polite">
          <div className="timeline-meta">
            <span>Timeline</span>
            <span>{autoBounceBeatLabel}</span>
          </div>
          <div className="timeline-track">
            <div
              className="timeline-fill"
              style={{ width: `${Math.round(autoBounceProgress * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Recording controls */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">
            <Film size={15} aria-hidden="true" />
            Recording
          </span>
          {isRecording && (
            <span className="status-badge status-badge-rec">
              {secStr}s / {maxSecStr}s
            </span>
          )}
        </div>

        <p className="panel-desc">
          Rekam gerakan kanvas (tanpa garis bantu/overlay) hingga {maxSecStr} detik untuk diexport ke
          GIF atau MP4.
        </p>

        <div className="record-btn-row">
          {!isRecording ? (
            <button
              type="button"
              className="record-btn record-btn-start"
              onClick={onStartRecording}
            >
              <Circle size={15} fill="currentColor" aria-hidden="true" />
              <span>Record</span>
            </button>
          ) : (
            <button
              type="button"
              className="record-btn record-btn-stop"
              onClick={onStopRecording}
            >
              <Square size={14} fill="currentColor" aria-hidden="true" />
              <span>Stop</span>
            </button>
          )}

          <button
            type="button"
            className="record-btn record-btn-magic"
            disabled={isRecording}
            title="Otomatis nyalakan Auto Bounce dan rekam 3 detik"
            onClick={onQuickRecordAutoBounce}
          >
            <Wand2 size={15} aria-hidden="true" />
            <span>Auto 3d</span>
          </button>
        </div>

        {isRecording && (
          <div className="progress-bar-wrap" role="progressbar" aria-valuenow={Math.round(recPct)} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-bar-fill progress-bar-rec" style={{ width: `${recPct}%` }} />
          </div>
        )}

        {recordingError && (
          <p className="inline-alert inline-alert-error" role="alert">
            {recordingError}
          </p>
        )}

        {recordingResult && !isRecording && (
          <div className="rec-preview-card">
            <div className="rec-preview-head">
              <span>
                Preview Rekaman ({(recordingResult.durationMs / 1000).toFixed(1)}d &bull;{' '}
                {recordingResult.gifFrames.length} frame)
              </span>
              <button
                type="button"
                className="icon-tiny-btn"
                title="Hapus rekaman"
                aria-label="Hapus rekaman"
                onClick={onClearRecording}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>

            {recordingResult.videoUrl ? (
              <video
                src={recordingResult.videoUrl}
                controls
                loop
                autoPlay
                muted
                playsInline
                className="rec-preview-media"
              />
            ) : (
              <FrameLoopPreview frames={recordingResult.gifFrames} fps={recordingResult.fps} />
            )}

            <button type="button" className="secondary-cta-btn" onClick={onGoToExport}>
              Lanjut ke Export GIF / MP4
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef } from 'react';

function FrameLoopPreview({ frames, fps }: { frames: HTMLCanvasElement[]; fps: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (frames.length === 0 || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = frames[0].width;
    canvas.height = frames[0].height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let idx = 0;
    const interval = window.setInterval(() => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(frames[idx], 0, 0);
      idx = (idx + 1) % frames.length;
    }, Math.round(1000 / Math.max(6, fps)));

    return () => window.clearInterval(interval);
  }, [frames, fps]);

  return <canvas ref={canvasRef} className="rec-preview-media" aria-label="Preview loop rekaman" />;
}

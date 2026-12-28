import { Sparkles } from './Deco';
import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  } from 'lucide-react';
import { AspectRatio, ExportFormat, RecordingResult } from '../types';
import {
  detectMediaSupport,
  encodeFramesToGif,
  exportCanvasAsPng,
  exportPngSequence,
  triggerBlobDownload,
} from '../engine/exportGif';

interface ExportPanelProps {
  recordingResult: RecordingResult | null;
  getCleanCanvas: () => HTMLCanvasElement | null;
  onQuickRecordAutoBounce: () => void;
  isRecording: boolean;
}

const ASPECT_OPTIONS: Array<{ id: AspectRatio; label: string }> = [
  { id: 'original', label: 'Asli' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
];

export function ExportPanel({
  recordingResult,
  getCleanCanvas,
  onQuickRecordAutoBounce,
  isRecording,
}: ExportPanelProps) {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [aspect, setAspect] = useState<AspectRatio>('original');
  const [quality, setQuality] = useState(80);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'info' | 'error'; text: string } | null>(
    null
  );

  const support = useMemo(() => detectMediaSupport(), []);

  const handleExport = async () => {
    setStatusMsg(null);
    setProgress(0);
    setIsExporting(true);

    try {
      if (format === 'png') {
        const clean = getCleanCanvas();
        if (!clean) throw new Error('Kanvas belum siap.');
        await exportCanvasAsPng(clean, aspect, quality, `jinggel-jinggel-${Date.now()}.png`);
        setProgress(100);
        setStatusMsg({ kind: 'ok', text: 'PNG berhasil disimpan ke perangkatmu!' });
        return;
      }

      if (format === 'gif') {
        if (!recordingResult || recordingResult.gifFrames.length === 0) {
          throw new Error(
            'Belum ada rekaman. Tekan "Rekam Auto 3d" di bawah atau rekam di tab Animasi.'
          );
        }
        const gifBlob = await encodeFramesToGif(recordingResult.gifFrames, {
          aspect,
          qualityPercent: quality,
          fps: recordingResult.fps,
          onProgress: (p) => setProgress(p),
        });
        await triggerBlobDownload(gifBlob, `jinggel-jinggel-${Date.now()}.gif`);
        const sizeKb = Math.round(gifBlob.size / 1024);
        setStatusMsg({
          kind: 'ok',
          text: `GIF animasi berhasil disimpan (${sizeKb} KB)!`,
        });
        return;
      }

      // MP4 / WebM video export
      if (!recordingResult || !recordingResult.videoBlob) {
        if (!support.mediaRecorder) {
          throw new Error(
            'Browser ini tidak mendukung MediaRecorder API. Gunakan export GIF atau urutan PNG.'
          );
        }
        throw new Error(
          'Belum ada rekaman video. Tekan "Rekam Auto 3d" atau rekam dulu di tab Animasi.'
        );
      }

      const ext = recordingResult.videoMimeType?.includes('mp4') ? 'mp4' : 'webm';
      await triggerBlobDownload(recordingResult.videoBlob, `jinggel-jinggel-${Date.now()}.${ext}`);
      setProgress(100);
      setStatusMsg({
        kind: 'ok',
        text:
          ext === 'mp4'
            ? 'Video MP4 berhasil disimpan!'
            : 'Browser merekam dalam format WebM (fallback otomatis dari MP4). File berhasil disimpan!',
      });
    } catch (err) {
      setStatusMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengekspor media.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handlePngSequenceFallback = async () => {
    if (!recordingResult || recordingResult.gifFrames.length === 0) {
      setStatusMsg({ kind: 'error', text: 'Belum ada frame rekaman untuk diunduh.' });
      return;
    }
    setIsExporting(true);
    setProgress(0);
    setStatusMsg(null);
    try {
      const count = await exportPngSequence(
        recordingResult.gifFrames,
        aspect,
        quality,
        (p) => setProgress(p)
      );
      setStatusMsg({
        kind: 'ok',
        text: `${count} frame PNG berurutan berhasil diunduh.`,
      });
    } catch (err) {
      setStatusMsg({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengunduh urutan PNG.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const needsRecording = (format === 'gif' || format === 'mp4') && !recordingResult;

  return (
    <div className="panel-section">
      {/* Format selector */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">
            <Download size={15} aria-hidden="true" />
            Format Export
          </span>
        </div>

        <div className="format-grid" role="radiogroup" aria-label="Pilih format export">
          <button
            type="button"
            role="radio"
            aria-checked={format === 'png'}
            className={`format-card ${format === 'png' ? 'format-card-active' : ''}`}
            onClick={() => {
              setFormat('png');
              setStatusMsg(null);
            }}
          >
            <ImageIcon size={20} aria-hidden="true" />
            <strong>PNG</strong>
            <span>Gambar diam</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={format === 'gif'}
            className={`format-card ${format === 'gif' ? 'format-card-active' : ''}`}
            onClick={() => {
              setFormat('gif');
              setStatusMsg(null);
            }}
          >
            <Sparkles size={20} aria-hidden="true" />
            <strong>GIF</strong>
            <span>Loop animasi</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={format === 'mp4'}
            className={`format-card ${format === 'mp4' ? 'format-card-active' : ''}`}
            onClick={() => {
              setFormat('mp4');
              setStatusMsg(null);
            }}
          >
            <Film size={20} aria-hidden="true" />
            <strong>{support.mp4 ? 'MP4' : support.webm ? 'WebM' : 'Video'}</strong>
            <span>{support.mp4 ? 'Siap' : support.webm ? 'Fallback' : 'Tidak ada'}</span>
          </button>
        </div>

        {/* Browser capability honesty banner */}
        {format === 'mp4' && !support.mp4 && (
          <p className="inline-alert inline-alert-info">
            <Info size={14} aria-hidden="true" />
            <span>
              {support.webm
                ? 'Browser ini belum mendukung rekaman MP4 native, jadi otomatis memakai WebM. Kamu juga bisa pilih GIF!'
                : 'Browser ini tidak mendukung MediaRecorder API. Gunakan GIF atau urutan PNG sebagai fallback.'}
            </span>
          </p>
        )}
      </div>

      {/* Aspect Ratio */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">Rasio Frame</span>
        </div>
        <div className="pattern-pills" role="radiogroup" aria-label="Pilih rasio export">
          {ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={aspect === opt.id}
              className={`pattern-pill ${aspect === opt.id ? 'pattern-pill-active' : ''}`}
              onClick={() => setAspect(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quality */}
      <div className="panel-block">
        <div className="slider-label-line">
          <label htmlFor="export-quality" className="slider-label">
            Kualitas Export
          </label>
          <span className="slider-val">
            {quality >= 85 ? 'Tinggi' : quality >= 55 ? 'Standar' : 'Ringan'} ({quality}%)
          </span>
        </div>
        <input
          id="export-quality"
          type="range"
          min={30}
          max={100}
          step={5}
          value={quality}
          style={{
            background: `linear-gradient(90deg, var(--pink) 0%, var(--purple) ${((quality - 30) / 70) * 100}%, var(--border) ${((quality - 30) / 70) * 100}%)`,
          }}
          onChange={(e) => setQuality(Number(e.target.value))}
        />
        <p className="slider-hint">
          Semakin tinggi makin tajam; GIF dibatasi ringan agar cepat dikirim ke chat.
        </p>
      </div>

      {/* Action button */}
      <div className="panel-block">
        {needsRecording ? (
          <button
            type="button"
            className="primary-cta-btn"
            disabled={isRecording}
            onClick={onQuickRecordAutoBounce}
          >
            <Sparkles size={17} aria-hidden="true" />
            <span>{isRecording ? 'Sedang merekam...' : 'Rekam Auto 3d untuk Export'}</span>
          </button>
        ) : (
          <button
            type="button"
            className="primary-cta-btn"
            disabled={isExporting}
            onClick={handleExport}
          >
            {isExporting ? (
              <>
                <Loader2 size={17} className="spin" aria-hidden="true" />
                <span>Memproses... {progress}%</span>
              </>
            ) : (
              <>
                <Download size={17} aria-hidden="true" />
                <span>
                  Simpan {format === 'mp4' ? (support.mp4 ? 'MP4' : 'WebM') : format.toUpperCase()}
                </span>
              </>
            )}
          </button>
        )}

        {isExporting && (
          <div
            className="progress-bar-wrap"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
          </div>
        )}

        {recordingResult && format !== 'png' && (
          <button
            type="button"
            className="secondary-cta-btn"
            disabled={isExporting}
            onClick={handlePngSequenceFallback}
          >
            <Layers size={15} aria-hidden="true" />
            <span>Fallback: Unduh Urutan PNG</span>
          </button>
        )}

        {statusMsg && (
          <p
            className={`inline-alert ${
              statusMsg.kind === 'ok'
                ? 'inline-alert-ok'
                : statusMsg.kind === 'error'
                  ? 'inline-alert-error'
                  : 'inline-alert-info'
            }`}
            role={statusMsg.kind === 'error' ? 'alert' : 'status'}
          >
            {statusMsg.kind === 'ok' && <CheckCircle2 size={14} aria-hidden="true" />}
            <span>{statusMsg.text}</span>
          </p>
        )}
      </div>

      {/* Browser support summary */}
      <div className="support-summary">
        <span className="support-chip support-ok">PNG: OK</span>
        <span className="support-chip support-ok">GIF: OK (Lokal)</span>
        <span className={`support-chip ${support.mediaRecorder ? 'support-ok' : 'support-warn'}`}>
          Video: {support.preferredVideoLabel}
        </span>
      </div>
    </div>
  );
}

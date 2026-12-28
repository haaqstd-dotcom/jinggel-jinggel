import { Sparkles } from './components/Deco';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Keyboard,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import {
  AutoBouncePattern,
  CheekPoint,
  DEFAULT_PARAMS,
  LoadedImage,
  PhysicsParams,
  RecordingResult,
  SampleImage,
  ToolMode,
  UndoSnapshot,
} from './types';
import {
  createCheekMaskCanvas,
  loadImageFromFile,
  loadImageFromUrl,
  paintMaskBlob,
} from './engine/imageLoader';
import { detectMediaSupport } from './engine/exportGif';
import { Header } from './components/Header';
import { UploadPhoto } from './components/UploadPhoto';
import { Toolbar } from './components/Toolbar';
import { EditorCanvas, EditorCanvasHandle } from './components/EditorCanvas';
import { CheekControls } from './components/CheekControls';
import { RecordingPanel } from './components/RecordingPanel';
import { ExportPanel } from './components/ExportPanel';

type InspectorTab = 'controls' | 'animation' | 'export';

const MAX_RECORDING_MS = 10_000;
const RECORDING_FPS = 16;

export default function App() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [isLoadingImage, setIsLoadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [tool, setTool] = useState<ToolMode>('squish');
  const [params, setParams] = useState<PhysicsParams>(DEFAULT_PARAMS);
  const [cheeks, setCheeks] = useState<CheekPoint[]>([]);
  const [selectedCheekId, setSelectedCheekId] = useState<string | null>(null);
  const [showMask, setShowMask] = useState(true);
  const [activeTab, setActiveTab] = useState<InspectorTab>('controls');
  const [showHelp, setShowHelp] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Auto bounce state
  const [autoBounce, setAutoBounce] = useState(false);
  const [autoBouncePattern, setAutoBouncePattern] = useState<AutoBouncePattern>('alternating');
  const [autoBounceProgress, setAutoBounceProgress] = useState(0);
  const [autoBounceBeatLabel, setAutoBounceBeatLabel] = useState('Siap');

  // Mask & Undo
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [maskVersion, setMaskVersion] = useState(0);
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const [recordingResult, setRecordingResult] = useState<RecordingResult | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const editorRef = useRef<EditorCanvasHandle>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const gifFramesRef = useRef<HTMLCanvasElement[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recFrameTimerRef = useRef<number | null>(null);
  const recStartTimeRef = useRef<number>(0);
  const recAutoStopTimeoutRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const initialCheeksRef = useRef<CheekPoint[]>([]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const cleanupVideoUrl = useCallback((res: RecordingResult | null) => {
    if (res?.videoUrl) {
      URL.revokeObjectURL(res.videoUrl);
    }
  }, []);

  const stopRecordingInternal = useCallback(() => {
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (recFrameTimerRef.current) {
      window.clearInterval(recFrameTimerRef.current);
      recFrameTimerRef.current = null;
    }
    if (recAutoStopTimeoutRef.current) {
      window.clearTimeout(recAutoStopTimeoutRef.current);
      recAutoStopTimeoutRef.current = null;
    }

    const durationMs = Math.max(200, Date.now() - recStartTimeRef.current);
    const frames = [...gifFramesRef.current];
    const recorder = mediaRecorderRef.current;

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'video/webm';
        const videoBlob =
          recordedChunksRef.current.length > 0
            ? new Blob(recordedChunksRef.current, { type: mime })
            : undefined;
        const videoUrl = videoBlob ? URL.createObjectURL(videoBlob) : undefined;

        setRecordingResult((prev) => {
          cleanupVideoUrl(prev);
          return {
            id: `rec-${Date.now()}`,
            createdAt: Date.now(),
            durationMs,
            fps: RECORDING_FPS,
            width: frames[0]?.width ?? 512,
            height: frames[0]?.height ?? 512,
            videoBlob,
            videoUrl,
            videoMimeType: mime,
            gifFrames: frames,
          };
        });
        setIsRecording(false);
        showToast(`Rekaman selesai (${(durationMs / 1000).toFixed(1)}d, ${frames.length} frame)!`);
      };
      try {
        recorder.stop();
      } catch {
        setIsRecording(false);
      }
      mediaRecorderRef.current = null;
    } else {
      setRecordingResult((prev) => {
        cleanupVideoUrl(prev);
        return {
          id: `rec-${Date.now()}`,
          createdAt: Date.now(),
          durationMs,
          fps: RECORDING_FPS,
          width: frames[0]?.width ?? 512,
          height: frames[0]?.height ?? 512,
          gifFrames: frames,
        };
      });
      setIsRecording(false);
      showToast(`Rekaman frame selesai (${frames.length} frame untuk GIF)!`);
    }
  }, [cleanupVideoUrl, showToast]);

  const startRecording = useCallback(
    (autoStopMs?: number) => {
      const cleanCanvas = editorRef.current?.getCleanCanvas();
      if (!cleanCanvas || isRecording) return;

      setRecordingError(null);
      recordedChunksRef.current = [];
      gifFramesRef.current = [];
      setRecordingElapsedMs(0);
      recStartTimeRef.current = Date.now();
      setIsRecording(true);

      // Capture clean frames for client-side GIF encoder (works in every browser!)
      const captureOneFrame = () => {
        const src = editorRef.current?.getCleanCanvas();
        if (!src) return;
        const copy = document.createElement('canvas');
        const capScale = Math.min(1, 560 / Math.max(src.width, src.height));
        copy.width = Math.max(64, Math.round(src.width * capScale));
        copy.height = Math.max(64, Math.round(src.height * capScale));
        const ctx = copy.getContext('2d');
        if (ctx) {
          ctx.drawImage(src, 0, 0, copy.width, copy.height);
          gifFramesRef.current.push(copy);
        }
      };

      // Capture first frame right after overlay hides
      window.setTimeout(captureOneFrame, 30);
      recFrameTimerRef.current = window.setInterval(
        captureOneFrame,
        Math.round(1000 / RECORDING_FPS)
      );

      // Also record native video via MediaRecorder if supported
      const support = detectMediaSupport();
      if (support.mediaRecorder && typeof cleanCanvas.captureStream === 'function') {
        try {
          const stream = cleanCanvas.captureStream(24);
          const options = support.preferredVideoMime
            ? { mimeType: support.preferredVideoMime, videoBitsPerSecond: 2_500_000 }
            : undefined;
          const recorder = options
            ? new MediaRecorder(stream, options)
            : new MediaRecorder(stream);

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              recordedChunksRef.current.push(ev.data);
            }
          };
          recorder.onerror = () => {
            setRecordingError(
              'MediaRecorder mengalami kendala, namun frame GIF tetap direkam dengan aman.'
            );
          };
          recorder.start(100);
          mediaRecorderRef.current = recorder;
        } catch {
          mediaRecorderRef.current = null;
          setRecordingError(
            'Rekaman video tidak tersedia di browser ini. Frame animasi tetap disimpan untuk export GIF!'
          );
        }
      }

      // Live elapsed timer + max duration safety stop
      recTimerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - recStartTimeRef.current;
        setRecordingElapsedMs(elapsed);
        if (elapsed >= MAX_RECORDING_MS) {
          stopRecordingInternal();
        }
      }, 100);

      if (autoStopMs) {
        recAutoStopTimeoutRef.current = window.setTimeout(() => {
          stopRecordingInternal();
        }, autoStopMs);
      }
    },
    [isRecording, stopRecordingInternal]
  );

  const handleQuickRecordAutoBounce = useCallback(() => {
    if (!image || isRecording) return;
    setAutoBounce(true);
    setActiveTab('animation');
    window.setTimeout(() => {
      startRecording(3200);
      showToast('Auto Bounce menyala & merekam 3 detik!');
    }, 100);
  }, [image, isRecording, startRecording, showToast]);

  const applyLoadedImage = useCallback(
    (loaded: LoadedImage, defaultCheekSpecs?: SampleImage['defaultCheeks']) => {
      const baseRadius = Math.round(Math.min(loaded.width, loaded.height) * 0.145);
      const createdCheeks: CheekPoint[] = defaultCheekSpecs
        ? defaultCheekSpecs.map((spec, idx) => ({
            id: `cheek-${idx + 1}-${Date.now()}`,
            label: spec.label,
            nx: spec.nx,
            ny: spec.ny,
            radius: Math.round(Math.min(loaded.width, loaded.height) * spec.radiusRatio),
          }))
        : [
            {
              id: `cheek-1-${Date.now()}`,
              label: 'Pipi Kiri',
              nx: 0.32,
              ny: 0.56,
              radius: baseRadius,
            },
            {
              id: `cheek-2-${Date.now()}`,
              label: 'Pipi Kanan',
              nx: 0.68,
              ny: 0.56,
              radius: baseRadius,
            },
          ];

      maskCanvasRef.current = createCheekMaskCanvas(loaded.width, loaded.height, createdCheeks);
      initialCheeksRef.current = createdCheeks;
      setImage(loaded);
      setCheeks(createdCheeks);
      setSelectedCheekId(null);
      setParams((prev) => ({ ...prev, areaSize: baseRadius }));
      setUndoStack([]);
      setAutoBounce(false);
      setRecordingError(null);
      setRecordingResult((prev) => {
        cleanupVideoUrl(prev);
        return null;
      });
      setMaskVersion((v) => v + 1);
      setTool('squish');
      setUploadError(null);

      if (loaded.wasDownscaled) {
        showToast(
          `Gambar dioptimalkan (${loaded.width}×${loaded.height}) agar animasi tetap super mulus.`
        );
      } else {
        showToast(`Siap! Coba tarik pipi pada "${loaded.name}"!`);
      }
    },
    [cleanupVideoUrl, showToast]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      setIsLoadingImage(true);
      setUploadError(null);
      try {
        const loaded = await loadImageFromFile(file);
        applyLoadedImage(loaded);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Gagal memuat gambar.');
      } finally {
        setIsLoadingImage(false);
      }
    },
    [applyLoadedImage]
  );

  const handleSampleSelected = useCallback(
    async (sample: SampleImage) => {
      setIsLoadingImage(true);
      setUploadError(null);
      try {
        const loaded = await loadImageFromUrl(
          document.documentElement.dataset.theme === 'dark' ? sample.url.replace('.svg', '-neraka.svg') : sample.url, sample.name);
        applyLoadedImage(loaded, sample.defaultCheeks);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Gagal memuat contoh karakter.');
      } finally {
        setIsLoadingImage(false);
      }
    },
    [applyLoadedImage]
  );

  // Global clipboard paste (Ctrl+V) image upload
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleFileSelected(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFileSelected]);

  // Undo snapshot helpers
  const pushUndoSnapshot = useCallback(() => {
    const maskUrl = maskCanvasRef.current ? maskCanvasRef.current.toDataURL() : null;
    setUndoStack((prev) => {
      const next = [...prev, { cheeks: cheeks.map((c) => ({ ...c })), maskDataUrl: maskUrl }];
      return next.length > 20 ? next.slice(next.length - 20) : next;
    });
  }, [cheeks]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCheeks(last.cheeks);

      if (last.maskDataUrl && maskCanvasRef.current) {
        const mask = maskCanvasRef.current;
        const img = new Image();
        img.onload = () => {
          const ctx = mask.getContext('2d');
          if (!ctx) return;
          ctx.clearRect(0, 0, mask.width, mask.height);
          ctx.drawImage(img, 0, 0, mask.width, mask.height);
          setMaskVersion((v) => v + 1);
        };
        img.src = last.maskDataUrl;
      }
      showToast('Perubahan terakhir dibatalkan.');
      return prev.slice(0, -1);
    });
  }, [showToast]);

  const handleAddCheek = useCallback(
    (nx: number, ny: number) => {
      const newCheek: CheekPoint = {
        id: `cheek-${Date.now()}-${Math.round(Math.random() * 1000)}`,
        label: `Pipi ${cheeks.length + 1}`,
        nx,
        ny,
        radius: params.areaSize,
      };
      setCheeks((prev) => [...prev, newCheek]);
      setSelectedCheekId(newCheek.id);

      // Paint matching soft mask zone automatically so it stretches right away
      const mask = maskCanvasRef.current;
      if (mask && image) {
        const ctx = mask.getContext('2d');
        if (ctx) {
          const scale = mask.width / Math.max(1, image.width);
          paintMaskBlob(ctx, nx * mask.width, ny * mask.height, params.areaSize * scale * 1.1, false);
          setMaskVersion((v) => v + 1);
        }
      }
    },
    [cheeks.length, image, params.areaSize]
  );

  const handleUpdateCheek = useCallback((id: string, nx: number, ny: number) => {
    setCheeks((prev) => prev.map((c) => (c.id === id ? { ...c, nx, ny } : c)));
  }, []);

  const handleDeleteCheek = useCallback(
    (id: string) => {
      pushUndoSnapshot();
      setCheeks((prev) => prev.filter((c) => c.id !== id));
      if (selectedCheekId === id) setSelectedCheekId(null);
    },
    [pushUndoSnapshot, selectedCheekId]
  );

  const handleParamsChange = useCallback((patch: Partial<PhysicsParams>) => {
    setParams((prev) => {
      const next = { ...prev, ...patch };
      if (patch.areaSize !== undefined) {
        setCheeks((old) => old.map((c) => ({ ...c, radius: next.areaSize })));
      }
      return next;
    });
  }, []);

  const handleResetEditor = useCallback(() => {
    if (!image) return;
    if (isRecording) stopRecordingInternal();
    setAutoBounce(false);
    editorRef.current?.resetDeformation();
    setParams({
      ...DEFAULT_PARAMS,
      areaSize: Math.round(Math.min(image.width, image.height) * 0.145),
    });
    const resetCheeks = initialCheeksRef.current.map((c) => ({ ...c }));
    setCheeks(resetCheeks);
    setSelectedCheekId(null);
    maskCanvasRef.current = createCheekMaskCanvas(image.width, image.height, resetCheeks);
    setMaskVersion((v) => v + 1);
    setUndoStack([]);
    showToast('Gambar dan parameter dikembalikan ke awal.');
  }, [image, isRecording, stopRecordingInternal, showToast]);

  const handleResetAll = useCallback(() => {
    if (isRecording) stopRecordingInternal();
    setAutoBounce(false);
    setImage(null);
    setCheeks([]);
    setSelectedCheekId(null);
    setUndoStack([]);
    setRecordingResult((prev) => {
      cleanupVideoUrl(prev);
      return null;
    });
    setParams(DEFAULT_PARAMS);
    setUploadError(null);
  }, [isRecording, stopRecordingInternal, cleanupVideoUrl]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!image) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'v':
        case 's':
          setTool('squish');
          break;
        case 'p':
          setTool('place');
          break;
        case 'b':
          setTool('brush');
          break;
        case 'e':
          setTool('eraser');
          break;
        case ' ':
          e.preventDefault();
          setAutoBounce((b) => !b);
          break;
        case 'escape':
          setShowHelp(false);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [image, handleUndo]);

  return (
    <div className="app-shell">
      <Header
        hasImage={Boolean(image)}
        onResetAll={handleResetAll}
        onOpenHelp={() => setShowHelp(true)}
      />

      <main className="app-main">
        {!image ? (
          <UploadPhoto
            onFileSelected={handleFileSelected}
            onSampleSelected={handleSampleSelected}
            isLoading={isLoadingImage}
            errorMessage={uploadError}
          />
        ) : (
          <div className="workspace">
            <Toolbar
              tool={tool}
              onToolChange={setTool}
              showMask={showMask}
              onToggleMask={() => setShowMask((m) => !m)}
              canUndo={undoStack.length > 0}
              onUndo={handleUndo}
              onReset={handleResetEditor}
              onUploadFile={handleFileSelected}
            />

            <EditorCanvas
              ref={editorRef}
              image={image}
              tool={tool}
              params={params}
              cheeks={cheeks}
              selectedCheekId={selectedCheekId}
              showMask={showMask}
              autoBounce={autoBounce}
              autoBouncePattern={autoBouncePattern}
              isRecording={isRecording}
              maskCanvasRef={maskCanvasRef}
              maskVersion={maskVersion}
              onMaskChanged={() => setMaskVersion((v) => v + 1)}
              onBeforeMutate={pushUndoSnapshot}
              onAddCheek={handleAddCheek}
              onUpdateCheek={handleUpdateCheek}
              onSelectCheek={setSelectedCheekId}
              onAutoBounceTick={(p, label) => {
                setAutoBounceProgress(p);
                setAutoBounceBeatLabel(label);
              }}
            />

            <aside className="inspector" aria-label="Panel kontrol, animasi, dan export">
              <div className="inspector-tabs" role="tablist" aria-label="Menu panel">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'controls'}
                  className={`inspector-tab ${activeTab === 'controls' ? 'inspector-tab-active' : ''}`}
                  onClick={() => setActiveTab('controls')}
                >
                  <Sliders size={15} aria-hidden="true" />
                  <span>Kontrol</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'animation'}
                  className={`inspector-tab ${activeTab === 'animation' ? 'inspector-tab-active' : ''}`}
                  onClick={() => setActiveTab('animation')}
                >
                  <Film size={15} aria-hidden="true" />
                  <span>Animasi</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'export'}
                  className={`inspector-tab ${activeTab === 'export' ? 'inspector-tab-active' : ''}`}
                  onClick={() => setActiveTab('export')}
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Export</span>
                </button>
              </div>

              <div className="inspector-body">
                {activeTab === 'controls' && (
                  <CheekControls
                    params={params}
                    cheeks={cheeks}
                    selectedCheekId={selectedCheekId}
                    tool={tool}
                    onParamsChange={handleParamsChange}
                    onSelectCheek={setSelectedCheekId}
                    onDeleteCheek={handleDeleteCheek}
                    onSwitchToPlace={() => setTool('place')}
                    onTestJiggle={() => editorRef.current?.jigglePulse()}
                  />
                )}

                {activeTab === 'animation' && (
                  <RecordingPanel
                    autoBounce={autoBounce}
                    autoBouncePattern={autoBouncePattern}
                    autoBounceProgress={autoBounceProgress}
                    autoBounceBeatLabel={autoBounceBeatLabel}
                    onToggleAutoBounce={() => setAutoBounce((b) => !b)}
                    onChangePattern={setAutoBouncePattern}
                    isRecording={isRecording}
                    recordingElapsedMs={recordingElapsedMs}
                    maxRecordingMs={MAX_RECORDING_MS}
                    recordingResult={recordingResult}
                    recordingError={recordingError}
                    onStartRecording={() => startRecording()}
                    onStopRecording={stopRecordingInternal}
                    onQuickRecordAutoBounce={handleQuickRecordAutoBounce}
                    onClearRecording={() => {
                      cleanupVideoUrl(recordingResult);
                      setRecordingResult(null);
                    }}
                    onGoToExport={() => setActiveTab('export')}
                  />
                )}

                {activeTab === 'export' && (
                  <ExportPanel
                    recordingResult={recordingResult}
                    getCleanCanvas={() => editorRef.current?.getCleanCanvas() ?? null}
                    onQuickRecordAutoBounce={handleQuickRecordAutoBounce}
                    isRecording={isRecording}
                  />
                )}
              </div>
            </aside>
          </div>
        )}
      </main>

      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          <Sparkles size={14} aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {showHelp && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-modal-title"
          onClick={() => setShowHelp(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 id="help-modal-title">Panduan jinggel-jinggel</h2>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Tutup panduan"
                onClick={() => setShowHelp(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="modal-body">
              <ol className="help-steps">
                <li>
                  <strong>Upload atau pilih karakter</strong> — Gunakan JPG, PNG, WebP (atau tempel
                  dengan Ctrl+V).
                </li>
                <li>
                  <strong>Atur area pipi</strong> — Pakai alat <em>Area (P)</em> untuk menambah/menggeser
                  titik pipi, atau <em>Brush (B) / Eraser (E)</em> untuk mewarnai area elastis dengan
                  halus.
                </li>
                <li>
                  <strong>Tarik &amp; lepaskan!</strong> — Di mode <em>Tarik (V)</em>, drag pipi pakai
                  mouse atau multi-touch untuk melihat efek spring physics, wobble, dan bounce.
                </li>
                <li>
                  <strong>Auto Bounce &amp; Record</strong> — Buka tab <em>Animasi</em> untuk memutar
                  gerak otomatis dan merekam hasilnya.
                </li>
                <li>
                  <strong>Simpan hasil</strong> — Buka tab <em>Export</em> untuk mengunduh PNG, GIF
                  animasi lokal, atau MP4/WebM.
                </li>
              </ol>

              <div className="shortcut-box">
                <h3>
                  <Keyboard size={15} aria-hidden="true" />
                  Pintasan Keyboard
                </h3>
                <div className="shortcut-grid">
                  <span>
                    <kbd>V</kbd> Mode Tarik / Squish
                  </span>
                  <span>
                    <kbd>P</kbd> Tambah Area Pipi
                  </span>
                  <span>
                    <kbd>B</kbd> Brush Mask
                  </span>
                  <span>
                    <kbd>E</kbd> Eraser Mask
                  </span>
                  <span>
                    <kbd>Space</kbd> Toggle Auto Bounce
                  </span>
                  <span>
                    <kbd>Ctrl+Z</kbd> Undo
                  </span>
                </div>
              </div>

              <div className="privacy-banner">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>
                  Semua proses gambar, fisika, rekaman, dan export GIF berjalan 100% lokal di browser.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

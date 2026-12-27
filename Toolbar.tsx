import { useRef } from 'react';
import {
  Eraser,
  Eye,
  EyeOff,
  Hand,
  MapPinPlus,
  Paintbrush,
  RotateCcw,
  Undo2,
  Upload,
} from 'lucide-react';
import { ToolMode } from '../types';

interface ToolbarProps {
  tool: ToolMode;
  onToolChange: (tool: ToolMode) => void;
  showMask: boolean;
  onToggleMask: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
  onUploadFile: (file: File) => void;
}

const TOOL_ITEMS: Array<{
  id: ToolMode;
  label: string;
  shortcut: string;
  icon: typeof Hand;
  title: string;
}> = [
  {
    id: 'squish',
    label: 'Tarik',
    shortcut: 'V',
    icon: Hand,
    title: 'Mode Tarik & Squish (V) — drag pipi untuk melihat efek elastis',
  },
  {
    id: 'place',
    label: 'Area',
    shortcut: 'P',
    icon: MapPinPlus,
    title: 'Place Area (P) — klik untuk menambah atau geser titik pipi',
  },
  {
    id: 'brush',
    label: 'Brush',
    shortcut: 'B',
    icon: Paintbrush,
    title: 'Brush (B) — kuas untuk menambah area elastis',
  },
  {
    id: 'eraser',
    label: 'Eraser',
    shortcut: 'E',
    icon: Eraser,
    title: 'Eraser (E) — hapus sebagian area elastis',
  },
];

export function Toolbar({
  tool,
  onToolChange,
  showMask,
  onToggleMask,
  canUndo,
  onUndo,
  onReset,
  onUploadFile,
}: ToolbarProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <aside className="toolbar" aria-label="Alat editor">
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadFile(f);
          e.target.value = '';
        }}
      />

      <button
        type="button"
        className="tool-btn tool-btn-upload"
        title="Ganti gambar (Upload JPG, PNG, WebP)"
        aria-label="Upload gambar baru"
        onClick={() => fileRef.current?.click()}
      >
        <Upload size={19} aria-hidden="true" />
        <span className="tool-label">Upload</span>
      </button>

      <div className="toolbar-divider" aria-hidden="true" />

      <div className="toolbar-group" role="radiogroup" aria-label="Pilih mode alat">
        {TOOL_ITEMS.map(({ id, label, shortcut, icon: Icon, title }) => {
          const active = tool === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`tool-btn ${active ? 'tool-btn-active' : ''}`}
              title={title}
              aria-label={`${label} (${shortcut})`}
              onClick={() => onToolChange(id)}
            >
              <Icon size={19} aria-hidden="true" />
              <span className="tool-label">{label}</span>
              <span className="tool-kbd" aria-hidden="true">
                {shortcut}
              </span>
            </button>
          );
        })}
      </div>

      <div className="toolbar-divider" aria-hidden="true" />

      <button
        type="button"
        className={`tool-btn ${showMask ? 'tool-btn-tint' : ''}`}
        title={showMask ? 'Sembunyikan overlay area pipi' : 'Tampilkan overlay area pipi'}
        aria-label={showMask ? 'Sembunyikan mask' : 'Tampilkan mask'}
        aria-pressed={showMask}
        onClick={onToggleMask}
      >
        {showMask ? <Eye size={19} aria-hidden="true" /> : <EyeOff size={19} aria-hidden="true" />}
        <span className="tool-label">Area</span>
      </button>

      <button
        type="button"
        className="tool-btn"
        disabled={!canUndo}
        title="Urungkan perubahan terakhir (Ctrl+Z)"
        aria-label="Undo"
        onClick={onUndo}
      >
        <Undo2 size={19} aria-hidden="true" />
        <span className="tool-label">Undo</span>
      </button>

      <button
        type="button"
        className="tool-btn"
        title="Kembalikan pipi dan deformasi ke awal"
        aria-label="Reset deformasi"
        onClick={onReset}
      >
        <RotateCcw size={19} aria-hidden="true" />
        <span className="tool-label">Reset</span>
      </button>
    </aside>
  );
}

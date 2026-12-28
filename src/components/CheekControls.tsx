import { Sparkles } from './Deco';
import { Sliders, Trash2, Plus, Zap } from 'lucide-react';
import { CheekPoint, PHYSICS_PRESETS, PhysicsParams, ToolMode } from '../types';

interface CheekControlsProps {
  params: PhysicsParams;
  cheeks: CheekPoint[];
  selectedCheekId: string | null;
  tool: ToolMode;
  onParamsChange: (patch: Partial<PhysicsParams>) => void;
  onSelectCheek: (id: string | null) => void;
  onDeleteCheek: (id: string) => void;
  onSwitchToPlace: () => void;
  onTestJiggle: () => void;
}

interface SliderRowProps {
  id: string;
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (value: number) => void;
}

function SliderRow({
  id,
  label,
  hint,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
}: SliderRowProps) {
  const pct = ((value - min) / Math.max(0.0001, max - min)) * 100;
  return (
    <div className="slider-row">
      <div className="slider-label-line">
        <label htmlFor={id} className="slider-label">
          {label}
        </label>
        <span className="slider-val">{displayValue}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{
          background: `linear-gradient(90deg, var(--pink) 0%, var(--purple) ${pct}%, var(--border) ${pct}%)`,
        }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
      <p className="slider-hint">{hint}</p>
    </div>
  );
}

export function CheekControls({
  params,
  cheeks,
  selectedCheekId,
  tool,
  onParamsChange,
  onSelectCheek,
  onDeleteCheek,
  onSwitchToPlace,
  onTestJiggle,
}: CheekControlsProps) {
  return (
    <div className="panel-section">
      {/* Texture presets */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">
            <Sparkles size={15} aria-hidden="true" />
            Preset Tekstur
          </span>
          <button
            type="button"
            className="chip-action-btn"
            onClick={onTestJiggle}
            title="Berikan goyangan cepat untuk mencoba efek fisika"
          >
            <Zap size={13} aria-hidden="true" />
            Coel!
          </button>
        </div>
        <div className="preset-grid">
          {PHYSICS_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="preset-pill"
              title={preset.description}
              onClick={() => onParamsChange(preset.params)}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main deformation sliders */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">
            <Sliders size={15} aria-hidden="true" />
            Parameter Elastisitas
          </span>
        </div>

        <SliderRow
          id="ctrl-softness"
          label="Softness"
          hint="Lebar dan kelembutan falloff deformasi"
          value={params.softness}
          min={0}
          max={100}
          step={1}
          displayValue={`${params.softness}%`}
          onChange={(v) => onParamsChange({ softness: v })}
        />

        <SliderRow
          id="ctrl-squish"
          label="Squish"
          hint="Besarnya perubahan bentuk saat ditarik"
          value={params.squish}
          min={0}
          max={100}
          step={1}
          displayValue={`${params.squish}%`}
          onChange={(v) => onParamsChange({ squish: v })}
        />

        <SliderRow
          id="ctrl-wobble"
          label="Wobble"
          hint="Intensitas getaran jeli setelah tarikan dilepas"
          value={params.wobble}
          min={0}
          max={100}
          step={1}
          displayValue={`${params.wobble}%`}
          onChange={(v) => onParamsChange({ wobble: v })}
        />

        <SliderRow
          id="ctrl-bounce"
          label="Bounce"
          hint="Kekuatan pantulan / overshoot elastis"
          value={params.bounce}
          min={0}
          max={100}
          step={1}
          displayValue={`${params.bounce}%`}
          onChange={(v) => onParamsChange({ bounce: v })}
        />
      </div>

      {/* Area & Brush sliders */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">Area &amp; Kuas</span>
        </div>

        <SliderRow
          id="ctrl-area-size"
          label="Area Size"
          hint="Ukuran lingkaran area pipi elastis"
          value={params.areaSize}
          min={40}
          max={220}
          step={2}
          displayValue={`${params.areaSize} px`}
          onChange={(v) => onParamsChange({ areaSize: v })}
        />

        <SliderRow
          id="ctrl-brush-width"
          label="Brush Width"
          hint="Ukuran kuas Brush &amp; Eraser"
          value={params.brushWidth}
          min={10}
          max={200}
          step={2}
          displayValue={`${params.brushWidth} px`}
          onChange={(v) => onParamsChange({ brushWidth: v })}
        />
      </div>

      {/* Spring physics fine tuning */}
      <details className="advanced-physics">
        <summary>Setelan Lanjutan Spring Physics</summary>
        <div className="advanced-physics-body">
          <SliderRow
            id="ctrl-stiffness"
            label="Stiffness"
            hint="Kekuatan pegas mengembalikan bentuk"
            value={params.stiffness}
            min={0.1}
            max={1.0}
            step={0.02}
            displayValue={params.stiffness.toFixed(2)}
            onChange={(v) => onParamsChange({ stiffness: v })}
          />
          <SliderRow
            id="ctrl-damping"
            label="Damping"
            hint="Redaman gerakan berulang"
            value={params.damping}
            min={0.0}
            max={1.0}
            step={0.02}
            displayValue={params.damping.toFixed(2)}
            onChange={(v) => onParamsChange({ damping: v })}
          />
          <SliderRow
            id="ctrl-mass"
            label="Mass"
            hint="Berat efek pipi (makin besar makin lambat)"
            value={params.mass}
            min={0.5}
            max={2.2}
            step={0.05}
            displayValue={params.mass.toFixed(2)}
            onChange={(v) => onParamsChange({ mass: v })}
          />
        </div>
      </details>

      {/* Placed cheek spots */}
      <div className="panel-block">
        <div className="panel-block-head">
          <span className="panel-block-title">Titik Pipi ({cheeks.length})</span>
          <button
            type="button"
            className={`chip-action-btn ${tool === 'place' ? 'chip-action-btn-active' : ''}`}
            onClick={onSwitchToPlace}
          >
            <Plus size={13} aria-hidden="true" />
            Tambah
          </button>
        </div>

        {cheeks.length === 0 ? (
          <p className="empty-mini-hint">
            Belum ada titik pipi. Klik &ldquo;Tambah&rdquo; lalu ketuk gambar, atau langsung pakai Brush!
          </p>
        ) : (
          <ul className="cheek-list">
            {cheeks.map((c) => {
              const selected = c.id === selectedCheekId;
              return (
                <li
                  key={c.id}
                  className={`cheek-item ${selected ? 'cheek-item-selected' : ''}`}
                >
                  <button
                    type="button"
                    className="cheek-select-btn"
                    onClick={() => onSelectCheek(selected ? null : c.id)}
                  >
                    <span className="cheek-dot" aria-hidden="true" />
                    <span>{c.label}</span>
                  </button>
                  <button
                    type="button"
                    className="cheek-delete-btn"
                    aria-label={`Hapus ${c.label}`}
                    title={`Hapus ${c.label}`}
                    onClick={() => onDeleteCheek(c.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

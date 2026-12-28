import { Sparkles } from './Deco';
import { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, ShieldCheck, ClipboardPaste } from 'lucide-react';
import { SAMPLE_IMAGES, SampleImage } from '../types';

interface UploadPhotoProps {
  onFileSelected: (file: File) => void;
  onSampleSelected: (sample: SampleImage) => void;
  isLoading: boolean;
  errorMessage: string | null;
}

export function UploadPhoto({
  onFileSelected,
  onSampleSelected,
  isLoading,
  errorMessage,
}: UploadPhotoProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  return (
    <section className="upload-hero" aria-label="Pilih atau unggah gambar">
      <div className="upload-card">
        <div className="upload-badge">
          <Sparkles size={14} aria-hidden="true" />
          <span>Bikin pipi jadi kenyal &amp; membal!</span>
        </div>

        <h2 className="upload-title">Unggah foto atau coba karakter lucu</h2>
        <p className="upload-description">
          Tarik area pipi dengan mouse atau layar sentuh, atur tingkat kelembutan &amp; bounce, lalu
          rekam dan simpan sebagai PNG, GIF, atau MP4.
        </p>

        <div
          className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Area unggah gambar, klik atau seret file ke sini"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="dropzone-icon">
            <Upload size={28} aria-hidden="true" />
          </div>
          <p className="dropzone-primary">
            {isLoading ? 'Memuat gambar...' : 'Pilih gambar atau seret & lepas di sini'}
          </p>
          <div className="dropzone-hints">
            <span>
              <ImageIcon size={13} aria-hidden="true" />
              JPG, PNG, WebP (maks. 15 MB)
            </span>
            <span>
              <ClipboardPaste size={13} aria-hidden="true" />
              Bisa tempel dengan Ctrl+V
            </span>
          </div>
        </div>

        {errorMessage && (
          <p className="inline-alert inline-alert-error" role="alert">
            {errorMessage}
          </p>
        )}

        <div className="privacy-banner">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>
            <strong>Privasi terjaga:</strong> Gambar diproses 100% di browser perangkatmu dan tidak
            pernah diunggah ke server mana pun.
          </span>
        </div>

        <div className="samples-section">
          <div className="samples-header">
            <span className="samples-label">Atau langsung coba contoh:</span>
          </div>
          <div className="samples-grid">
            {SAMPLE_IMAGES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className="sample-card"
                disabled={isLoading}
                onClick={() => onSampleSelected(sample)}
              >
                <div className="sample-thumb-wrap">
                  <img src={sample.url} alt={sample.name} className="sample-thumb deco-flower" />
                  <img
                    src={sample.url.replace('.svg', '-neraka.svg')}
                    alt={sample.name}
                    className="sample-thumb deco-skull"
                  />
                </div>
                <span className="sample-name">{sample.name}</span>
                <span className="sample-subtitle">{sample.subtitle}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

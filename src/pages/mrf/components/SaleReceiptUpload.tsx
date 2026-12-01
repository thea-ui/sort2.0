import React, { useRef, useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Maximize2, RefreshCw, X } from 'lucide-react';
import { downscaleImageFile } from '../../../utils/imageDownscale';
import { PhotoLightbox } from '../../../components/common/PhotoLightbox';

interface SaleReceiptUploadProps {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

const MICRO_LABEL =
  'block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-strong)]/40';
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;

export const SaleReceiptUpload: React.FC<SaleReceiptUploadProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [showFull, setShowFull] = useState(false);

  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Use a JPG, PNG, or WebP image of the receipt.');
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setError('That image is too large (max 12 MB).');
      return;
    }

    setError(null);
    setProcessing(true);
    try {
      const dataUrl = await downscaleImageFile(file, 1600);
      onChange(dataUrl);
    } catch {
      setError('That image could not be read. Try a different photo.');
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={MICRO_LABEL}>Proof of payment / receipt</span>
        <span className="text-[10px] font-medium text-[var(--text-strong)]/40">Optional</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        className="hidden"
        disabled={disabled || processing}
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {value ? (
        <div className="relative overflow-hidden rounded-2xl border border-[var(--accent)]/25 bg-[var(--background)]">
          <img
            src={value}
            alt="Uploaded proof of payment receipt"
            className="max-h-44 w-full bg-[color-mix(in_srgb,var(--primary)_5%,white)] object-contain"
          />

          <div className="absolute top-2 right-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowFull(true)}
              aria-label="View receipt full screen"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/75"
            >
              <Maximize2 size={13} />
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={disabled || processing}
              aria-label="Replace receipt photo"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/75 disabled:opacity-50"
            >
              <RefreshCw size={13} />
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              disabled={disabled}
              aria-label="Remove receipt photo"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[var(--danger)] text-white transition hover:bg-[color-mix(in_srgb,var(--danger)_85%,black)] disabled:opacity-50"
            >
              <X size={13} />
            </button>
          </div>

          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full border border-white/60 bg-white/90 px-2.5 py-1 text-[10px] font-bold text-[var(--success-strong)] shadow-sm">
            <CheckCircle2 size={11} /> Receipt attached
          </span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || processing}
          className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-[var(--primary)]/20 bg-[var(--background)] px-4 py-3.5 text-left transition hover:border-[var(--accent)]/50 hover:bg-[color-mix(in_srgb,var(--accent)_5%,white)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--accent)_12%,white)] text-[var(--accent)]">
            {processing ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold text-[var(--text-strong)]">
              {processing ? 'Preparing receipt…' : 'Upload GCash screenshot or receipt photo'}
            </span>
            <span className="mt-0.5 block text-[10px] font-medium text-[var(--text-strong)]/45">
              JPG, PNG, or WebP. Attach proof of payment for this batch.
            </span>
          </span>
        </button>
      )}

      {error && (
        <p role="alert" className="text-[10px] font-semibold text-[var(--danger)]">
          {error}
        </p>
      )}

      <PhotoLightbox
        src={showFull ? value : null}
        alt="Proof of payment receipt"
        caption="Payment Receipt"
        onClose={() => setShowFull(false)}
      />
    </div>
  );
};

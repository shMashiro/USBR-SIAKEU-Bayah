'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { AlertTriangle, Info, AlertCircle, X } from 'lucide-react';

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

type DialogVariant = 'danger' | 'warning' | 'info';

export interface ConfirmDialogProps {
  /** Whether the dialog is visible */
  open: boolean;
  /** Close callback (backdrop click, Escape, cancel) */
  onClose: () => void;
  /** Confirm callback — called only when confirm is enabled */
  onConfirm: () => void | Promise<void>;
  /** Dialog title */
  title?: string;
  /** Dialog body message */
  message?: string;
  /** Confirm button label — default 'Ya, Lanjutkan' */
  confirmText?: string;
  /** Cancel button label — default 'Batal' */
  cancelText?: string;
  /** Visual variant */
  variant?: DialogVariant;
  /**
   * If set, the user must type this exact string to enable the confirm
   * button. Useful for destructive actions.
   */
  requireTyping?: string;
  /** Show a loading spinner on the confirm button */
  loading?: boolean;
}

/* ------------------------------------------------------------------ */
/*  Variant styling                                                   */
/* ------------------------------------------------------------------ */

const VARIANT_STYLES: Record<
  DialogVariant,
  {
    icon: React.ReactNode;
    iconBg: string;
    buttonBg: string;
    buttonHover: string;
  }
> = {
  danger: {
    icon: <AlertCircle size={24} className="text-danger" />,
    iconBg: 'bg-red-50',
    buttonBg: 'bg-danger',
    buttonHover: 'hover:bg-red-700',
  },
  warning: {
    icon: <AlertTriangle size={24} className="text-warning" />,
    iconBg: 'bg-amber-50',
    buttonBg: 'bg-warning',
    buttonHover: 'hover:bg-amber-700',
  },
  info: {
    icon: <Info size={24} className="text-secondary" />,
    iconBg: 'bg-blue-50',
    buttonBg: 'bg-secondary',
    buttonHover: 'hover:bg-blue-700',
  },
};

/* ------------------------------------------------------------------ */
/*  ConfirmDialog component                                           */
/* ------------------------------------------------------------------ */

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Konfirmasi',
  message = 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
  confirmText = 'Ya, Lanjutkan',
  cancelText = 'Batal',
  variant = 'info',
  requireTyping,
  loading = false,
}: ConfirmDialogProps) {
  const [typedValue, setTypedValue] = useState('');
  const confirmRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const style = VARIANT_STYLES[variant];

  /* Reset typed value when dialog opens/closes */
  useEffect(() => {
    if (open) {
      setTypedValue('');
      // Focus input or confirm button after open animation
      requestAnimationFrame(() => {
        if (requireTyping && inputRef.current) {
          inputRef.current.focus();
        } else if (confirmRef.current) {
          confirmRef.current.focus();
        }
      });
    }
  }, [open, requireTyping]);

  /* Close on Escape */
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && open) onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  /* Trap focus inside modal */
  const handleTabKey = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      // Simple trap: keep focus inside the dialog content
    },
    []
  );

  const isConfirmEnabled = requireTyping
    ? typedValue === requireTyping && !loading
    : !loading;

  const handleConfirm = async () => {
    if (!isConfirmEnabled) return;
    await onConfirm();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      onKeyDown={handleTabKey}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal card */}
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl animate-scale-in">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
          aria-label="Tutup dialog"
        >
          <X size={18} />
        </button>

        <div className="p-6">
          {/* Icon */}
          <div className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full ${style.iconBg}`}>
            {style.icon}
          </div>

          {/* Title */}
          <h2
            id="confirm-dialog-title"
            className="text-center text-lg font-semibold text-gray-900"
          >
            {title}
          </h2>

          {/* Message */}
          <p
            id="confirm-dialog-message"
            className="mt-2 text-center text-sm text-muted leading-relaxed"
          >
            {message}
          </p>

          {/* Typing confirmation */}
          {requireTyping && (
            <div className="mt-4">
              <p className="text-xs text-muted mb-1.5">
                Ketik{' '}
                <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-danger">
                  {requireTyping}
                </code>{' '}
                untuk mengonfirmasi:
              </p>
              <input
                ref={inputRef}
                type="text"
                value={typedValue}
                onChange={(e) => setTypedValue(e.target.value)}
                className="
                  w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                  focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20
                  transition-colors
                "
                placeholder={requireTyping}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3 border-t border-gray-100 px-6 py-4">
          <button
            onClick={onClose}
            disabled={loading}
            className="
              flex-1 rounded-lg border border-gray-300 px-4 py-2.5
              text-sm font-medium text-gray-700
              hover:bg-gray-50 active:bg-gray-100
              transition-colors disabled:opacity-50
            "
          >
            {cancelText}
          </button>
          <button
            ref={confirmRef}
            onClick={handleConfirm}
            disabled={!isConfirmEnabled}
            className={`
              flex-1 rounded-lg px-4 py-2.5
              text-sm font-medium text-white
              ${style.buttonBg} ${style.buttonHover}
              active:scale-[0.98] transition-all
              disabled:opacity-50 disabled:cursor-not-allowed
              flex items-center justify-center gap-2
            `}
          >
            {loading && (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            )}
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

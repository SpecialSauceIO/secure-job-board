'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';

export interface EmployerWalkthroughModalProps {
  open: boolean;
  onClose: () => void;
  runtimeLabel?: string;
}

const VIDEO_VERSION = '20261225_v4';

export function EmployerWalkthroughModal({
  open,
  onClose,
  runtimeLabel = '1:38',
}: EmployerWalkthroughModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      if (videoRef.current) {
        videoRef.current.pause();
      }
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="employer-walkthrough-modal-title"
      data-employer-walkthrough-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-5xl rounded-2xl border border-slate-800 bg-[#0b1220] shadow-[0_32px_90px_rgba(2,6,23,0.92)] overflow-hidden">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800 bg-[#0f172a]">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Platform Overview
            </span>
            <h2
              id="employer-walkthrough-modal-title"
              className="text-sm sm:text-base font-extrabold text-white truncate"
            >
              SpecialSauce.io Employer Platform Overview ({runtimeLabel})
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Employer Walkthrough"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* 16:9 Video Stage */}
        <div className="bg-[#020617] p-2 sm:p-3">
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-800 bg-[#020617]">
            <video
              ref={videoRef}
              controls
              autoPlay
              playsInline
              preload="metadata"
              poster={`/media/employer-ats-walkthrough-poster.png?v=${VIDEO_VERSION}`}
              src={`/media/employer-ats-walkthrough.mp4?v=${VIDEO_VERSION}`}
              className="h-full w-full object-contain bg-[#020617]"
            >
              <track
                kind="captions"
                src={`/media/employer-ats-walkthrough.vtt?v=${VIDEO_VERSION}`}
                srcLang="en"
                label="English"
                default
              />
            </video>
          </div>
        </div>

        {/* Wave 4C Pricing Clarity + CTA Footer */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 py-4 border-t border-slate-800 bg-[#0b1220]">
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold text-slate-100">
              $99/mo Employer Workspace • +$149 / 30-day Active Open Role • Unlimited Free Seats
            </p>
            <p className="text-xs text-slate-400">
              Start a free workspace test-drive with your work email—no credit card, no sales call.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <Link
              href="/signup/employer"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold text-center shadow-lg shadow-emerald-950/50 transition-colors"
            >
              Start Free Test-Drive ($0)
            </Link>
            <Link
              href="/employer-pricing"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 border border-slate-700 hover:border-slate-500 text-slate-200 hover:text-white text-xs sm:text-sm font-bold text-center transition-colors"
            >
              Compare Employer Pricing
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

'use client'

import { useState } from 'react'
import {
  FormalOfferRecord,
  getFormalOfferModeLabel,
  isFormalOfferExpired,
} from '@/lib/employer-ats'
import { respondToFormalOfferAction } from '@/app/dashboard/employer-ats-wave2-actions'

export default function ProfessionalFormalOfferCard({
  applicationId,
  initialOffer,
  onOfferUpdated,
}: {
  applicationId: string
  initialOffer: FormalOfferRecord
  onOfferUpdated?: (nextOffer: FormalOfferRecord) => void
}) {
  const [offer, setOffer] = useState<FormalOfferRecord>(initialOffer)
  const [legalName, setLegalName] = useState('')
  const [consent, setConsent] = useState(false)
  const [showDecline, setShowDecline] = useState(false)
  const [declineNote, setDeclineNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const isC2H = offer.mode === 'contract_to_hire'
  const modeLabel = getFormalOfferModeLabel(offer.mode)
  const isWithdrawn = offer.status === 'withdrawn'
  const isExpired =
    offer.status === 'pending_signature' && isFormalOfferExpired(offer.expiration_date)

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isExpired || isWithdrawn) return
    setErrorMsg(null)
    setSubmitting(true)
    try {
      const res = await respondToFormalOfferAction({
        applicationId,
        decision: 'accept',
        legalFullName: legalName,
        consentChecked: consent,
      })
      if (!res.ok || !res.offer) {
        setErrorMsg(res.error || 'Could not complete electronic signature.')
      } else {
        setOffer(res.offer)
        if (onOfferUpdated) onOfferUpdated(res.offer)
      }
    } catch {
      setErrorMsg('Network error submitting signature.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDecline = async () => {
    setErrorMsg(null)
    setSubmitting(true)
    try {
      const res = await respondToFormalOfferAction({
        applicationId,
        decision: 'decline',
        declineNote,
      })
      if (!res.ok || !res.offer) {
        setErrorMsg(res.error || 'Could not record decline response.')
      } else {
        setOffer(res.offer)
        setShowDecline(false)
        if (onOfferUpdated) onOfferUpdated(res.offer)
      }
    } catch {
      setErrorMsg('Network error submitting decline.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      data-formal-offer-card={applicationId}
      className={`rounded-xl border border-slate-800 bg-[#0f172a] p-5 sm:p-6 space-y-4 text-slate-100 ${
        offer.status === 'signed'
          ? 'ss-rail-emerald'
          : offer.status === 'declined' || isWithdrawn
          ? 'ss-rail-rose'
          : 'ss-rail-amber'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-slate-800">
        <div>
          <span className="ss-pill-emerald">
            {modeLabel} · v{offer.version}
          </span>
          <h2 className="text-lg font-semibold text-white mt-2">
            {offer.role_title} — {offer.employer_org_name}
          </h2>
        </div>

        <span
          className={`shrink-0 ${
            offer.status === 'signed'
              ? 'ss-pill-emerald'
              : offer.status === 'declined' || isWithdrawn
              ? 'ss-pill-rose'
              : 'ss-pill-amber'
          }`}
        >
          {offer.status === 'signed'
            ? '✓ Signed & Locked'
            : isWithdrawn
            ? 'Offer Withdrawn'
            : offer.status === 'declined'
            ? 'Declined'
            : isExpired
            ? 'Offer Expired'
            : 'Pending Your E-Signature'}
        </span>
      </div>

      {/* Structured Terms */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[13px]">
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
          <p className="text-[13px] font-medium text-slate-400">
            {isC2H ? 'Contract Rate & Cadence' : 'Compensation'}
          </p>
          <p className="font-mono tabular-nums font-semibold text-emerald-300 mt-1 text-[14px]">{offer.compensation}</p>
        </div>
        {isC2H && offer.contract_duration && (
          <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
            <p className="text-[13px] font-medium text-slate-400">Initial Contract Period</p>
            <p className="font-semibold text-white mt-1 text-[14px]">{offer.contract_duration}</p>
          </div>
        )}
        {isC2H && offer.conversion_terms && (
          <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
            <p className="text-[13px] font-medium text-slate-400">Target Direct W-2 Conversion</p>
            <p className="font-semibold text-sky-300 mt-1 text-[14px]">{offer.conversion_terms}</p>
          </div>
        )}
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
          <p className="text-[13px] font-medium text-slate-400">Target Start Date</p>
          <p className="font-mono tabular-nums font-semibold text-white mt-1 text-[14px]">{offer.target_start_date}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
          <p className="text-[13px] font-medium text-slate-400">Work Arrangement</p>
          <p className="font-semibold text-white mt-1 text-[14px]">{offer.work_arrangement}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
          <p className="text-[13px] font-medium text-slate-400">Reporting Manager</p>
          <p className="font-semibold text-white mt-1 text-[14px]">{offer.reporting_manager}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
          <p className="text-[13px] font-medium text-slate-400">Offer Expiration (CT)</p>
          <p className={`font-mono tabular-nums font-semibold mt-1 text-[14px] ${isExpired ? 'text-rose-300' : 'text-amber-300'}`}>
            {offer.expiration_date} (11:59 PM CT)
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-3.5">
          <p className="text-[13px] font-medium text-slate-400">Document Hash</p>
          <p className="font-mono tabular-nums text-[13px] text-sky-300 mt-1 truncate">
            {offer.content_sha256.slice(0, 16)}...
          </p>
        </div>
      </div>

      {/* Formal Letter Body */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 text-[15px] text-slate-200 whitespace-pre-line leading-relaxed">
        {offer.letter_body}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.12] px-4 py-3 text-[13px] font-semibold text-rose-200">
          {errorMsg}
        </div>
      )}

      {offer.status === 'signed' ? (
        <div className="rounded-xl border border-slate-800 ss-rail-emerald bg-[#0b1220] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[13px] space-y-0.5">
            <p className="font-semibold text-emerald-300 text-[14px]">
              Electronically Signed by {offer.signed_legal_name}
            </p>
            <p className="text-slate-400 font-mono tabular-nums">
              {offer.signed_at_cst || offer.signed_at} · Audit ID {offer.id.toUpperCase()}
            </p>
          </div>
          <a
            href={`/api/offers/signed-pdf/${encodeURIComponent(applicationId)}`}
            data-pro-download-signed-pdf="true"
            className="shrink-0 inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors"
          >
            Download Locked Signed PDF
          </a>
        </div>
      ) : isWithdrawn ? (
        <div
          data-offer-withdrawn-notice="true"
          className="rounded-xl border border-slate-800 bg-[#0b1220] ss-rail-rose p-4 text-[14px] text-rose-200 leading-relaxed"
        >
          This offer was withdrawn by the hiring team and can no longer be signed. Message the hiring team in Secure Chat if you have questions or expect a revised offer.
        </div>
      ) : offer.status === 'declined' ? (
        <p className="text-[14px] text-slate-400">
          You declined this offer{offer.decline_note ? `: "${offer.decline_note}"` : '.'}
        </p>
      ) : (
        <form onSubmit={handleAccept} className="rounded-xl border border-slate-800 bg-[#0b1220] p-4 sm:p-5 space-y-3.5">
          {isExpired && (
            <div
              data-offer-expired-notice="true"
              className="rounded-xl border border-amber-500/35 bg-amber-500/[0.12] px-4 py-3 text-[13px] font-medium text-amber-200 leading-relaxed"
            >
              This offer expired after {offer.expiration_date} (11:59 PM Central Time) and can no longer be signed. Please message the hiring team in Secure Chat if you need an updated deadline.
            </div>
          )}
          <p className="text-[14px] font-semibold text-white">
            Identity-Backed Electronic Acceptance
          </p>
          <div>
            <label className="block text-[13px] font-medium text-slate-300 mb-1.5">
              Type Your Full Legal Name *
            </label>
            <input
              type="text"
              name="esign_legal_name"
              required
              disabled={isExpired || isWithdrawn}
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="e.g., Morgan Vance"
              className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3.5 py-2.5 text-[15px] text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
            />
          </div>

          <label className="flex items-start gap-2.5 text-[14px] text-slate-300 cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              name="esign_consent"
              disabled={isExpired || isWithdrawn}
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1"
            />
            <span>
              I agree to sign this {modeLabel} electronically using my verified SpecialSauce identity and understand that my signature and timestamp will be locked in the audit trail.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowDecline((p) => !p)}
              className="text-[13px] font-semibold text-slate-400 hover:text-rose-300 cursor-pointer"
            >
              {showDecline ? 'Cancel Decline' : 'Decline Offer'}
            </button>
            <button
              type="submit"
              data-accept-esign-offer="true"
              disabled={submitting || isExpired || isWithdrawn}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2.5 text-[13px] font-semibold text-white transition-colors cursor-pointer"
            >
              {submitting ? 'Signing...' : isExpired ? 'Offer Expired' : 'Accept & E-Sign Offer'}
            </button>
          </div>

          {showDecline && (
            <div className="pt-3 border-t border-slate-800 space-y-2.5">
              <textarea
                rows={2}
                value={declineNote}
                onChange={(e) => setDeclineNote(e.target.value)}
                placeholder="Optional note to the hiring team..."
                className="w-full rounded-lg border border-slate-700 bg-[#0f172a] px-3 py-2 text-[14px] text-white placeholder:text-slate-500 focus:border-rose-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={handleDecline}
                className="rounded-lg border border-rose-500/35 bg-rose-500/[0.12] hover:bg-rose-500/20 px-4 py-2 text-[13px] font-semibold text-rose-200 transition-colors cursor-pointer"
              >
                Confirm Decline
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  )
}

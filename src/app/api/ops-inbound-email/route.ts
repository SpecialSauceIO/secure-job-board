import { NextRequest, NextResponse } from "next/server"
import {
  getOpsServiceClient,
  loadMergedOpsVault,
  saveMergedOpsVault,
} from "@/lib/ops-bridge"

function normalizeEmailHeaders(rawHeaders: any): Record<string, string> {
  const out: Record<string, string> = {}
  if (!rawHeaders) return out
  if (Array.isArray(rawHeaders)) {
    for (const entry of rawHeaders) {
      const name = String(entry?.name || entry?.key || "").trim().toLowerCase()
      const val = String(entry?.value || "").trim()
      if (name && val) out[name] = out[name] ? `${out[name]}, ${val}` : val
    }
    return out
  }
  if (typeof rawHeaders === "object") {
    for (const [k, v] of Object.entries(rawHeaders)) {
      const name = String(k || "").trim().toLowerCase()
      const val = Array.isArray(v) ? v.map((x) => String(x || "").trim()).filter(Boolean).join(", ") : String(v || "").trim()
      if (name && val) out[name] = val
    }
  }
  return out
}

function isAutoReplyOrBounceEmail(rawHeaders: any, senderEmail: string, subject: string): boolean {
  const headers = normalizeEmailHeaders(rawHeaders)
  const autoSubmitted = (headers["auto-submitted"] || "").toLowerCase()
  if (autoSubmitted && autoSubmitted !== "no") return true

  const xAutoreply = (headers["x-autoreply"] || "").toLowerCase()
  if (xAutoreply && !["no", "false", "0"].includes(xAutoreply)) return true

  const xAutorespond = (headers["x-autorespond"] || "").toLowerCase()
  if (xAutorespond && !["no", "false", "0"].includes(xAutorespond)) return true

  const precedence = `${headers["precedence"] || ""} ${headers["x-precedence"] || ""}`.toLowerCase()
  if (/\b(auto[-_]?reply|bulk|junk)\b/i.test(precedence)) return true

  if ((headers["return-path"] || "").trim() === "<>") return true

  const lowerSender = String(senderEmail || "").toLowerCase().trim()
  if (
    /^(mailer-daemon|postmaster|no-reply|noreply|donotreply)@/i.test(lowerSender) ||
    lowerSender.includes("mailer-daemon@") ||
    lowerSender.includes("postmaster@")
  ) {
    return true
  }

  const cleanSubject = String(subject || "").trim()
  if (
    /^\s*(automatic reply|auto[- ]?reply|autoreply|out of office|oof|undeliverable|returned mail)\s*:/i.test(
      cleanSubject
    ) ||
    /\b(delivery status notification|mail delivery failed|undeliverable:|returned mail:)\b/i.test(
      cleanSubject
    ) ||
    (/your special sauce/i.test(cleanSubject) && /verification code/i.test(cleanSubject))
  ) {
    return true
  }

  return false
}

function extractTicketId(text?: string | null): string | null {
  if (!text) return null
  const match = String(text).match(
    /\b(TKT-\d{4,10}|FB-\d{4,10}|INC-\d{4,10}|SEC-\d{4,10})\b/i
  )
  return match ? match[1].toUpperCase() : null
}

function stripQuotedHistory(rawText: string): string {
  let text = String(rawText || "").replace(/\r\n/g, "\n")
  // Cut at multi-line Gmail / Apple Mail / Outlook "On <date> ... wrote:"
  text = text.replace(/\nOn\s+[\s\S]{1,260}?wrote:\s*\n[\s\S]*$/i, "")
  // Cut at Special Sauce quoted email card signatures if included in reply
  const sigMarkers = [
    "SPECIAL SAUCE™ SUPPORT DESK",
    "SPECIAL SAUCE™ SUPPORT CENTER",
    "You can reply directly to this email (keep [",
    "-----Original Message-----",
    "________________________________",
  ]
  for (const marker of sigMarkers) {
    const idx = text.indexOf(marker)
    if (idx > 0) {
      text = text.slice(0, idx)
    }
  }

  const lines = text.split("\n")
  const cleaned: string[] = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (/^On .+ wrote:$/i.test(trimmed)) break
    if (/^From:\s+/i.test(trimmed) && cleaned.length > 0) break
    if (/^-{3,}\s*Original Message\s*-{3,}/i.test(trimmed)) break
    if (/^SPECIAL SAUCE™ SUPPORT (DESK|CENTER)/i.test(trimmed)) break
    if (/^✓\s*TICKET RESOLVED/i.test(trimmed)) break
    if (trimmed.startsWith(">")) continue
    cleaned.push(line)
  }
  return cleaned.join("\n").trim()
}

export async function POST(req: NextRequest) {
  try {
    const { createHmac, timingSafeEqual } = await import("crypto")
    const safeEq = (a: string, b: string) => {
      if (!a || !b) return false
      const ba = Buffer.from(a, "utf8")
      const bb = Buffer.from(b, "utf8")
      return ba.length === bb.length && timingSafeEqual(ba, bb)
    }
    const MAX_INBOUND_BODY_BYTES = 512 * 1024
    const declaredLen = Number(req.headers.get("content-length") || 0)
    if (Number.isFinite(declaredLen) && declaredLen > MAX_INBOUND_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 })
    }
    const rawReqText = await req.text()
    if (Buffer.byteLength(rawReqText, "utf8") > MAX_INBOUND_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 })
    }
    const authHeader = (req.headers.get("authorization") || "").trim()
    const opsHeader = (req.headers.get("x-ops-secret") || "").trim()
    const validSecrets = [
      process.env.OPS_WEBHOOK_SECRET,
      process.env.CRON_SECRET,
      process.env.OPS_SYNC_SECRET,
      process.env.OPS_INGEST_SECRET,
    ]
      .map((s) => (s || "").trim().replace(/^["']+|["']+$/g, "").trim())
      .filter(Boolean)
    const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim()
    const hasSecretMatch =
      validSecrets.length > 0 &&
      validSecrets.some(
        (sec) => safeEq(bearerToken, sec) || safeEq(opsHeader, sec)
      )
    const resendWhSecret = (process.env.RESEND_WEBHOOK_SECRET || "").trim()
    const svixId = (req.headers.get("svix-id") || "").trim()
    const svixTs = (req.headers.get("svix-timestamp") || "").trim()
    const svixSig = (req.headers.get("svix-signature") || "").trim()
    let hasVerifiedSvix = false
    if (resendWhSecret && svixId && svixTs && svixSig) {
      const tsNum = Number(svixTs)
      const keyBuf = Buffer.from(resendWhSecret.replace(/^whsec_/, ""), "base64")
      if (Number.isFinite(tsNum) && Math.abs(Math.floor(Date.now() / 1000) - tsNum) <= 300 && keyBuf.length > 0) {
        const expected = createHmac("sha256", keyBuf).update(`${svixId}.${svixTs}.${rawReqText}`, "utf8").digest("base64")
        hasVerifiedSvix = svixSig.split(/\s+/).some((p) => p.startsWith("v1,") && safeEq(p.slice(3), expected))
      }
    }
    if (!hasSecretMatch && !hasVerifiedSvix) {
      return NextResponse.json(
        { error: "Unauthorized webhook request" },
        { status: 401 }
      )
    }

    const payload = JSON.parse(rawReqText)
    const client = getOpsServiceClient()
    if (!client) {
      return NextResponse.json(
        { error: "Ops storage client unavailable" },
        { status: 500 }
      )
    }

    const emailData = payload?.data || payload
    const nowIso = new Date().toISOString()

    if (
      payload?.event_type === "heartbeat" ||
      emailData?.event_type === "heartbeat"
    ) {
      const vault = await loadMergedOpsVault(client)
      const latestChecks = Array.isArray(vault.monitor_meta?.latest_checks)
        ? vault.monitor_meta.latest_checks.filter(
            (chk: any) => chk.id !== "gmail_inbound_poller"
          )
        : undefined

      if (Array.isArray(vault.work_items)) {
        for (const w of vault.work_items) {
          if (
            w.state === "open" &&
            w.work_item_type === "System_Outage" &&
            (w.related_ref_id === "OPS-HEALTH-WATCHDOG" ||
              (typeof w.subject === "string" &&
                w.subject.includes("Gmail Poller Heartbeat Stale")))
          ) {
            w.state = "closed"
            w.status = "resolved"
            w.closed_at = nowIso
            w.updated_at = nowIso
            w.thread = Array.isArray(w.thread) ? w.thread : []
            w.thread.push({
              id: `MSG-${Date.now()}`,
              sender_name: "Special Sauce Watchdog",
              sender_role: "SYSTEM",
              body: "Auto-resolved: Fresh Gmail Inbound Support Sync heartbeat received.",
              created_at: nowIso,
            })
          }
        }
      }

      vault.monitor_meta = {
        ...(vault.monitor_meta || {}),
        last_gmail_heartbeat_at: nowIso,
        last_gmail_threads_scanned: Number(emailData?.threads_scanned ?? 0),
        last_gmail_replies_synced: Number(emailData?.replies_synced ?? 0),
        ...(latestChecks ? { latest_checks: latestChecks } : {}),
      }

      await saveMergedOpsVault(client, vault)
      return NextResponse.json({
        ok: true,
        heartbeat_recorded_at: nowIso,
      })
    }

    const rawFrom = String(
      emailData?.from?.email ||
        emailData?.from ||
        emailData?.sender ||
        emailData?.reporter_email ||
        ""
    ).trim()
    const senderEmailMatch = rawFrom.match(/<([^>]+)>/)
    const senderEmail = (
      senderEmailMatch ? senderEmailMatch[1] : rawFrom
    )
      .toLowerCase()
      .trim()

    const subject = String(emailData?.subject || "").trim()

    if (isAutoReplyOrBounceEmail(emailData?.headers, senderEmail, subject)) {
      if (hasSecretMatch) {
        const vault = await loadMergedOpsVault(client)
        vault.monitor_meta = {
          ...(vault.monitor_meta || {}),
          last_gmail_heartbeat_at: nowIso,
        }
        await saveMergedOpsVault(client, vault)
      }
      return NextResponse.json({
        ok: true,
        ignored: "auto_reply",
      })
    }

    let rawBody = String(
      emailData?.text ||
        emailData?.reply_text ||
        emailData?.body ||
        emailData?.content ||
        emailData?.html?.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<\/div>/gi, "\n").replace(/<[^>]+>/g, " ") ||
        ""
    ).trim()

    const cleanReply = stripQuotedHistory(rawBody).slice(0, 12000)
    const isReplySubject =
      /^(re|fwd?)\s*:/i.test(subject) ||
      /^\[(TKT|FB|INC|SEC)-\d+\]\s*(re|fwd?)\s*:/i.test(subject) ||
      /\b(re|fwd?)\s*:/i.test(subject)

    const isSelfSender =
      senderEmail === "support@specialsauce.io" ||
      senderEmail === "ops-alerts@specialsauce.io" ||
      senderEmail === "noreply@specialsauce.io" ||
      senderEmail === "no-reply@specialsauce.io" ||
      senderEmail.endsWith("@resend.dev")

    const isAutomatedLoop =
      !cleanReply ||
      cleanReply === subject ||
      isSelfSender ||
      cleanReply.startsWith("We received your update on ticket ") ||
      (!isReplySubject &&
        (subject.includes("✓ Resolved:") ||
          subject.includes("Support Ticket Received:") ||
          subject.includes("Support Ticket [") ||
          subject.includes("Update Confirmation:") ||
          subject.includes("In-App Reply from")))

    if (isAutomatedLoop) {
      return NextResponse.json({
        ok: true,
        ignored_self_notification: true,
      })
    }

    const vault = await loadMergedOpsVault(client)
    const workItems = vault.work_items

    const explicitTicketId =
      extractTicketId(emailData?.ticket_id) ||
      extractTicketId(subject) ||
      extractTicketId(rawBody)

    let targetIdx = -1
    if (explicitTicketId) {
      targetIdx = workItems.findIndex(
        (w: any) => String(w.id).toUpperCase() === explicitTicketId
      )
    }

    if (targetIdx === -1 && senderEmail) {
      const cleanSubj = subject
        .replace(/^(\[[^\]]+\]|re:|fwd?:|✓\s*resolved:|\s)+/gi, "")
        .toLowerCase()
        .trim()
      targetIdx = workItems.findIndex(
        (w: any) =>
          String(w.reporter_email || "").toLowerCase().trim() === senderEmail &&
          cleanSubj &&
          String(w.subject || "").toLowerCase().includes(cleanSubj)
      )
      if (targetIdx === -1) {
        targetIdx = workItems.findIndex(
          (w: any) =>
            String(w.reporter_email || "").toLowerCase().trim() === senderEmail &&
            w.work_item_type !== "System_Outage" &&
            w.work_item_type !== "Security_Alert"
        )
      }
    }

    if (targetIdx === -1) {
      return NextResponse.json(
        {
          ok: false,
          reason:
            "No matching ticket found for " + (explicitTicketId || senderEmail),
        },
        { status: 404 }
      )
    }

    const item = workItems[targetIdx]
    item.thread = Array.isArray(item.thread) ? item.thread : []
    const incomingMsgId = String(emailData?.message_id || "").trim()

    const alreadyExists = item.thread.some(
      (m: any) =>
        m.direction === "inbound_customer" &&
        ((incomingMsgId && m.gmail_message_id === incomingMsgId) ||
          String(m.text || "").trim() === cleanReply)
    )

    if (!alreadyExists) {
      item.state = "open"
      item.closed_at = null
      item.status = "pending_support"
      item.updated_at = nowIso
      item.thread.push({
        id: incomingMsgId ? `in-${incomingMsgId}` : "in-" + Date.now(),
        gmail_message_id: incomingMsgId || undefined,
        author: senderEmail || item.reporter_email || "Customer",
        direction: "inbound_customer",
        text: cleanReply,
        created_at: nowIso,
      })
      vault.work_items[targetIdx] = item
      vault.monitor_meta = {
        ...(vault.monitor_meta || {}),
        last_inbound_email_received_at: nowIso,
        last_inbound_email_ticket_id: item.id,
      }
      vault.monitor_meta = {
      ...(vault.monitor_meta || {}),
      last_gmail_heartbeat_at: nowIso,
    }
    await saveMergedOpsVault(client, vault)
    }

    return NextResponse.json({
      ok: true,
      ticket_id: item.id,
      deduplicated: alreadyExists,
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Inbound email sync failed" },
      { status: 500 }
    )
  }
}

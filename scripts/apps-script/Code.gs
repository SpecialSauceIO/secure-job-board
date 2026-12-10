/**
 * SpecialSauce.io — Gmail Inbound Support Sync & Heartbeat Poller (Code.gs)
 *
 * Deployed in Google Apps Script (script.google.com) under support@specialsauce.io.
 *
 * Tab 2 & Tab 10 Invariants Preserved:
 * - pollInboundSupportEmails() is the first function in Code.gs.
 * - syncSupportRepliesToOps() remains exported as a backward-compatible alias.
 * - All external UrlFetchApp calls strictly target https://www.specialsauce.io
 *   (with "www.", never bare apex) to avoid 307/308 POST body/header stripping.
 * - Heartbeat fires on every clean run so last_gmail_heartbeat_at stays fresh
 *   well inside the 45-minute Telemetry threshold (5-minute cadence = 9x redundancy).
 * - Overlap lock (LockService), bounded Gmail query (newer_than:7d, max 25 threads),
 *   exponential-backoff retry on transient Google storage errors (DEADLINE_EXCEEDED /
 *   server error occurred), and idempotent single-trigger setup (setupSupportSyncTrigger).
 *
 * Required Script Property (Project Settings -> Script Properties):
 *   OPS_WEBHOOK_SECRET = <same value as OPS_WEBHOOK_SECRET or CRON_SECRET in Vercel>
 */

var INBOUND_WEBHOOK_URL = "https://www.specialsauce.io/api/ops-inbound-email";
var GMAIL_SEARCH_QUERY =
  'in:inbox newer_than:7d -from:me -from:support@specialsauce.io -from:ops-alerts@specialsauce.io -from:noreply@specialsauce.io -from:no-reply@specialsauce.io -subject:"Automatic reply:" -subject:"Out of Office:" -subject:"Undeliverable:" -subject:"verification code" (TKT- OR FB- OR INC- OR SEC- OR subject:"Support Ticket" OR subject:"Special Sauce" OR subject:"Re:")';
var MAX_THREADS_PER_RUN = 25;
var MAX_MESSAGE_AGE_DAYS = 7;
var MAX_RUNTIME_MS = 240000; // 4m safety cutoff (well under Apps Script 6m hard cap)
var PROCESSED_IDS_PROP_KEY = "SS_PROCESSED_GMAIL_MSG_IDS_V1";
var MAX_PROCESSED_IDS = 150;
var TRIGGER_INTERVAL_MINUTES = 5;
var TRANSIENT_ERROR_SENTINEL = { __ssTransientGoogleError: true };

// Optional fallback ONLY if you are not using Project Settings -> Script Properties.
// Leave blank when OPS_WEBHOOK_SECRET (or CRON_SECRET) is set in Script Properties.
var FALLBACK_WEBHOOK_SECRET = "";

/**
 * Primary entrypoint (kept first in Code.gs per Tab 2 invariant).
 * Polls recent support replies, forwards new customer messages to
 * https://www.specialsauce.io/api/ops-inbound-email, and records a fresh heartbeat.
 */
function pollInboundSupportEmails() {
  var startedAt = Date.now();
  var lock = LockService.getScriptLock();

  if (!lock.tryLock(5000)) {
    console.info("[SupportSync] Previous execution still holds script lock; exiting cleanly.");
    return { ok: true, skipped: "lock_busy" };
  }

  try {
    var secretLookup = getWebhookSecret_();
    if (secretLookup.transient) {
      console.warn(
        "[SupportSync] Transient Google storage error while reading Script Properties; exiting cleanly so next 5m run retries."
      );
      return { ok: false, transient_google_error: true, stage: "script_properties" };
    }
    var webhookSecret = secretLookup.secret;
    if (!webhookSecret) {
      throw new Error(
        "Missing OPS_WEBHOOK_SECRET (or CRON_SECRET) in Apps Script Project Settings -> Script Properties."
      );
    }

    var processedLookup = loadProcessedMessageIds_();
    if (processedLookup.transient) {
      console.warn(
        "[SupportSync] Transient Google storage error while reading processed IDs; exiting cleanly so next 5m run retries."
      );
      return { ok: false, transient_google_error: true, stage: "load_processed_ids" };
    }
    var processedSet = processedLookup.map;
    var processedDirty = false;
    var threadsScanned = 0;
    var repliesSynced = 0;
    var cutoffMs = Date.now() - MAX_MESSAGE_AGE_DAYS * 24 * 60 * 60 * 1000;

    var threads = withTransientRetry_("GmailApp.search", function () {
      return GmailApp.search(GMAIL_SEARCH_QUERY, 0, MAX_THREADS_PER_RUN);
    });

    if (threads === TRANSIENT_ERROR_SENTINEL || !Array.isArray(threads)) {
      console.warn(
        "[SupportSync] Transient Google backend/storage error during GmailApp.search after retries; exiting cleanly so next 5m run retries."
      );
      return { ok: false, transient_google_error: true, stage: "search" };
    }

    threadsScanned = threads.length;

    for (var t = 0; t < threads.length; t++) {
      if (Date.now() - startedAt > MAX_RUNTIME_MS) {
        console.warn("[SupportSync] Approaching runtime budget; pausing scan cleanly until next tick.");
        break;
      }

      var thread = threads[t];
      var messages = withTransientRetry_("thread.getMessages", function () {
        return thread.getMessages();
      });

      if (messages === TRANSIENT_ERROR_SENTINEL || !Array.isArray(messages)) {
        console.warn("[SupportSync] Skipping thread due to transient Google storage error.");
        continue;
      }

      for (var m = 0; m < messages.length; m++) {
        if (Date.now() - startedAt > MAX_RUNTIME_MS) {
          break;
        }

        var msg = messages[m];
        var msgMeta = withTransientRetry_("message.readMeta", function () {
          return {
            id: String(msg.getId() || "").trim(),
            from: String(msg.getFrom() || "").trim(),
            subject: String(msg.getSubject() || "").trim(),
            dateMs: msg.getDate() ? msg.getDate().getTime() : Date.now(),
            headers: {
              "auto-submitted": String(msg.getHeader("Auto-Submitted") || "").trim(),
              "x-auto-response-suppress": String(msg.getHeader("X-Auto-Response-Suppress") || "").trim(),
              "x-autoreply": String(msg.getHeader("X-Autoreply") || "").trim(),
              "x-autorespond": String(msg.getHeader("X-Autorespond") || "").trim(),
              precedence: String(msg.getHeader("Precedence") || "").trim(),
              "x-precedence": String(msg.getHeader("X-Precedence") || "").trim(),
              "return-path": String(msg.getHeader("Return-Path") || "").trim(),
            },
          };
        });

        if (msgMeta === TRANSIENT_ERROR_SENTINEL || !msgMeta || !msgMeta.id) {
          continue;
        }
        if (processedSet[msgMeta.id]) {
          continue;
        }
        if (msgMeta.dateMs < cutoffMs) {
          continue;
        }
        if (isSelfOrSystemSender_(msgMeta.from)) {
          processedSet[msgMeta.id] = true;
          processedDirty = true;
          continue;
        }
        if (isAutoReplyOrBounce_(msgMeta)) {
          console.info(
            "[SupportSync] Skipping automated reply/bounce/OTP echo (" +
              msgMeta.id +
              ", from=" +
              msgMeta.from +
              ", subject=" +
              msgMeta.subject +
              ")."
          );
          processedSet[msgMeta.id] = true;
          processedDirty = true;
          continue;
        }

        var plainBody = withTransientRetry_("message.getPlainBody", function () {
          return String(msg.getPlainBody() || "");
        });

        if (plainBody === TRANSIENT_ERROR_SENTINEL || plainBody === null) {
          console.warn("[SupportSync] Skipping message " + msgMeta.id + " due to transient Gmail read error.");
          continue;
        }

        var ticketId =
          extractTicketId_(msgMeta.subject) || extractTicketId_(plainBody);

        var postResult = postToInboundWebhook_(webhookSecret, {
          event_type: "inbound_email",
          ticket_id: ticketId,
          message_id: msgMeta.id,
          from: msgMeta.from,
          subject: msgMeta.subject,
          headers: msgMeta.headers,
          text: plainBody,
          received_at: new Date(msgMeta.dateMs).toISOString(),
        });

        if (postResult.status === 200) {
          processedSet[msgMeta.id] = true;
          processedDirty = true;
          if (!postResult.body || (!postResult.body.ignored_self_notification && !postResult.body.deduplicated)) {
            repliesSynced++;
          }
        } else if (postResult.status === 404) {
          // Unmatched external email (no corresponding ticket in Ops Vault); mark processed so we do not loop forever.
          console.info(
            "[SupportSync] Unmatched inbound email (" +
              msgMeta.id +
              ", ticket=" +
              (ticketId || "none") +
              "): HTTP 404"
          );
          processedSet[msgMeta.id] = true;
          processedDirty = true;
        } else if (postResult.status === 401 || postResult.status === 403) {
          throw new Error(
            "[SupportSync] Auth rejected by ops-inbound-email (HTTP " +
              postResult.status +
              "). Verify OPS_WEBHOOK_SECRET in Script Properties."
          );
        } else {
          // Transient 5xx or network issue; leave unmarked so next 5m run retries this message.
          console.warn(
            "[SupportSync] Deferred message " +
              msgMeta.id +
              " due to webhook HTTP " +
              postResult.status
          );
        }
      }
    }

    if (processedDirty) {
      saveProcessedMessageIds_(processedSet);
    }

    // Always emit a fresh heartbeat on clean runs so ops-health stays well inside the 45m threshold.
    var hbResult = postToInboundWebhook_(webhookSecret, {
      event_type: "heartbeat",
      threads_scanned: threadsScanned,
      replies_synced: repliesSynced,
      source: "google_apps_script_poller",
      timestamp: new Date().toISOString(),
    });

    if (hbResult.status === 401 || hbResult.status === 403) {
      throw new Error(
        "[SupportSync] Heartbeat auth rejected (HTTP " +
          hbResult.status +
          "). Verify OPS_WEBHOOK_SECRET in Script Properties."
      );
    }
    if (hbResult.status !== 200) {
      console.warn(
        "[SupportSync] Heartbeat returned non-200 HTTP " +
          hbResult.status +
          "; next 5m run will retry."
      );
    }

    return {
      ok: hbResult.status === 200,
      threads_scanned: threadsScanned,
      replies_synced: repliesSynced,
      duration_ms: Date.now() - startedAt,
    };
  } catch (err) {
    if (isTransientGoogleError_(err)) {
      console.warn(
        "[SupportSync] Caught transient Google backend/storage error; exiting cleanly: " +
          String(err && err.message ? err.message : err)
      );
      return { ok: false, transient_google_error: true };
    }
    console.error(
      "[SupportSync] Fatal error: " + String(err && err.message ? err.message : err)
    );
    throw err;
  } finally {
    try {
      lock.releaseLock();
    } catch (releaseErr) {
      // Ignore release errors on shutdown
    }
  }
}

/**
 * Backward-compatible alias for existing triggers named syncSupportRepliesToOps.
 */
function syncSupportRepliesToOps() {
  return pollInboundSupportEmails();
}

/**
 * Idempotent single-trigger installer.
 * Run ONCE manually in script.google.com after pasting Code.gs:
 *   1. Deletes ALL existing triggers in this Apps Script project (eliminates duplicates).
 *   2. Installs ONE single time-based trigger running every 5 minutes (288 runs/day,
 *      9x redundancy inside the 45-minute Telemetry heartbeat threshold).
 */
function setupSupportSyncTrigger() {
  var existing = ScriptApp.getProjectTriggers().slice();
  var removed = 0;
  for (var i = 0; i < existing.length; i++) {
    ScriptApp.deleteTrigger(existing[i]);
    removed++;
  }

  ScriptApp.newTrigger("pollInboundSupportEmails")
    .timeBased()
    .everyMinutes(TRIGGER_INTERVAL_MINUTES)
    .create();

  var summary =
    "[SupportSync] Deleted " +
    removed +
    " old trigger(s) and created 1 clean trigger: pollInboundSupportEmails every " +
    TRIGGER_INTERVAL_MINUTES +
    " minutes.";
  console.info(summary);
  return summary;
}

/**
 * Diagnostic helper to inspect active project triggers from the Apps Script editor.
 */
function listActiveTriggers() {
  var triggers = ScriptApp.getProjectTriggers();
  var info = triggers.map(function (t) {
    return {
      id: t.getUniqueId(),
      handler: t.getHandlerFunction(),
      eventType: String(t.getEventType()),
    };
  });
  console.info("[SupportSync] Active triggers (" + info.length + "): " + JSON.stringify(info));
  return info;
}

// ---------------------------------------------------------------------------
// Internal Helpers
// ---------------------------------------------------------------------------

function getWebhookSecret_() {
  var props = withTransientRetry_("PropertiesService.getScriptProperties", function () {
    return PropertiesService.getScriptProperties();
  });

  if (props === TRANSIENT_ERROR_SENTINEL) {
    return { secret: "", transient: true };
  }

  if (props) {
    var candidateKeys = [
      "OPS_WEBHOOK_SECRET",
      "CRON_SECRET",
      "OPS_SYNC_SECRET",
      "OPS_INGEST_SECRET",
      "WEBHOOK_SECRET",
      "OPS_SECRET",
    ];
    for (var i = 0; i < candidateKeys.length; i++) {
      var val = withTransientRetry_("PropertiesService.getProperty", function () {
        return props.getProperty(candidateKeys[i]);
      });
      if (val === TRANSIENT_ERROR_SENTINEL) {
        return { secret: "", transient: true };
      }
      if (val && String(val).trim()) {
        return { secret: String(val).trim(), transient: false };
      }
    }
  }

  if (FALLBACK_WEBHOOK_SECRET && String(FALLBACK_WEBHOOK_SECRET).trim()) {
    return { secret: String(FALLBACK_WEBHOOK_SECRET).trim(), transient: false };
  }
  return { secret: "", transient: false };
}

function loadProcessedMessageIds_() {
  var map = {};
  var raw = withTransientRetry_("PropertiesService.loadProcessedIds", function () {
    return PropertiesService.getScriptProperties().getProperty(PROCESSED_IDS_PROP_KEY);
  });
  if (raw === TRANSIENT_ERROR_SENTINEL) {
    return { map: map, transient: true };
  }
  if (!raw) return { map: map, transient: false };
  try {
    var arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      for (var i = 0; i < arr.length; i++) {
        if (arr[i]) map[String(arr[i])] = true;
      }
    }
  } catch (e) {
    console.warn("[SupportSync] Resetting malformed processed IDs cache.");
  }
  return { map: map, transient: false };
}

function saveProcessedMessageIds_(map) {
  var keys = Object.keys(map || {});
  if (keys.length > MAX_PROCESSED_IDS) {
    keys = keys.slice(keys.length - MAX_PROCESSED_IDS);
  }
  withTransientRetry_("PropertiesService.saveProcessedIds", function () {
    PropertiesService.getScriptProperties().setProperty(
      PROCESSED_IDS_PROP_KEY,
      JSON.stringify(keys)
    );
    return true;
  });
}

function extractTicketId_(text) {
  if (!text) return null;
  var m = String(text).match(/\b(TKT-\d{4,10}|FB-\d{4,10}|INC-\d{4,10}|SEC-\d{4,10})\b/i);
  return m ? m[1].toUpperCase() : null;
}

function isSelfOrSystemSender_(rawFrom) {
  var raw = String(rawFrom || "").toLowerCase();
  var emailMatch = raw.match(/<([^>]+)>/);
  var email = (emailMatch ? emailMatch[1] : raw).trim();
  if (!email) return true;
  if (
    email === "support@specialsauce.io" ||
    email === "ops-alerts@specialsauce.io" ||
    email === "noreply@specialsauce.io" ||
    email === "no-reply@specialsauce.io" ||
    email.indexOf("@resend.dev") !== -1
  ) {
    return true;
  }
  return false;
}

function isAutoReplyOrBounce_(msgMeta) {
  var headers = (msgMeta && msgMeta.headers) || {};
  var autoSubmitted = String(headers["auto-submitted"] || "").trim().toLowerCase();
  if (autoSubmitted && autoSubmitted !== "no") return true;

  var xAutoreply = String(headers["x-autoreply"] || "").trim().toLowerCase();
  if (xAutoreply && xAutoreply !== "no" && xAutoreply !== "false" && xAutoreply !== "0") {
    return true;
  }

  var xAutorespond = String(headers["x-autorespond"] || "").trim().toLowerCase();
  if (xAutorespond && xAutorespond !== "no" && xAutorespond !== "false" && xAutorespond !== "0") {
    return true;
  }

  var precedence = (
    String(headers.precedence || "") +
    " " +
    String(headers["x-precedence"] || "")
  ).toLowerCase();
  if (/\b(auto[-_]?reply|bulk|junk)\b/i.test(precedence)) return true;

  var returnPath = String(headers["return-path"] || "").trim();
  if (returnPath === "<>") return true;

  var rawFrom = String((msgMeta && msgMeta.from) || "").toLowerCase();
  var emailMatch = rawFrom.match(/<([^>]+)>/);
  var senderEmail = (emailMatch ? emailMatch[1] : rawFrom).trim();
  if (
    /^(mailer-daemon|postmaster|no-reply|noreply|donotreply)@/i.test(senderEmail) ||
    senderEmail.indexOf("mailer-daemon@") !== -1 ||
    senderEmail.indexOf("postmaster@") !== -1
  ) {
    return true;
  }

  var subject = String((msgMeta && msgMeta.subject) || "").trim();
  if (
    /^\s*(automatic reply|auto[- ]?reply|autoreply|out of office|oof|undeliverable|returned mail)\s*:/i.test(
      subject
    ) ||
    /\b(delivery status notification|mail delivery failed|undeliverable:|returned mail:)\b/i.test(
      subject
    ) ||
    (/your special sauce/i.test(subject) && /verification code/i.test(subject))
  ) {
    return true;
  }

  return false;
}

function isTransientGoogleError_(err) {
  var msg = String(err && err.message ? err.message : err || "").toLowerCase();
  return (
    msg.indexOf("server error occurred") !== -1 ||
    msg.indexOf("deadline_exceeded") !== -1 ||
    msg.indexOf("reading from storage") !== -1 ||
    msg.indexOf("service unavailable") !== -1 ||
    msg.indexOf("service gmail failed") !== -1 ||
    msg.indexOf("service invoked too many times") !== -1 ||
    msg.indexOf("temporary failure") !== -1 ||
    msg.indexOf("internal error") !== -1 ||
    msg.indexOf("unexpected error") !== -1 ||
    msg.indexOf("address unavailable") !== -1 ||
    msg.indexOf("dns error") !== -1 ||
    msg.indexOf("timeout") !== -1
  );
}

/**
 * Retries transient Google Apps Script backend/storage errors up to 2 times
 * with exponential backoff (1.5s, 3.5s). Returns TRANSIENT_ERROR_SENTINEL if
 * all retries hit transient Google errors; rethrows non-transient errors immediately.
 */
function withTransientRetry_(label, fn) {
  var backoffs = [1500, 3500];
  for (var attempt = 0; attempt <= backoffs.length; attempt++) {
    try {
      return fn();
    } catch (err) {
      if (!isTransientGoogleError_(err)) {
        throw err;
      }
      if (attempt < backoffs.length) {
        console.warn(
          "[SupportSync] Transient Google error in " +
            label +
            " (attempt " +
            (attempt + 1) +
            "/" +
            (backoffs.length + 1) +
            "): " +
            String(err && err.message ? err.message : err)
        );
        Utilities.sleep(backoffs[attempt]);
      } else {
        console.warn(
          "[SupportSync] Exhausted retries on transient Google error in " +
            label +
            ": " +
            String(err && err.message ? err.message : err)
        );
        return TRANSIENT_ERROR_SENTINEL;
      }
    }
  }
  return TRANSIENT_ERROR_SENTINEL;
}

function postToInboundWebhook_(secret, payloadObj) {
  var options = {
    method: "post",
    contentType: "application/json",
    headers: {
      Authorization: "Bearer " + secret,
      "x-ops-secret": secret,
    },
    payload: JSON.stringify(payloadObj),
    muteHttpExceptions: true,
  };

  var backoffs = [1500, 3500];
  for (var attempt = 0; attempt <= backoffs.length; attempt++) {
    try {
      var res = UrlFetchApp.fetch(INBOUND_WEBHOOK_URL, options);
      var code = res.getResponseCode();
      var text = res.getContentText();
      var parsed = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch (jsonErr) {
        parsed = null;
      }

      if (code >= 500 && attempt < backoffs.length) {
        console.warn("[SupportSync] Webhook HTTP " + code + "; retrying after backoff.");
        Utilities.sleep(backoffs[attempt]);
        continue;
      }
      return { status: code, body: parsed, raw: text };
    } catch (err) {
      if (attempt < backoffs.length) {
        console.warn(
          "[SupportSync] UrlFetchApp error (attempt " +
            (attempt + 1) +
            "): " +
            String(err && err.message ? err.message : err)
        );
        Utilities.sleep(backoffs[attempt]);
      } else {
        return { status: 0, body: null, raw: String(err && err.message ? err.message : err) };
      }
    }
  }

  return { status: 0, body: null, raw: "unreachable" };
}

"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/utils/supabase/client"
import { getDashboardLivePulse } from "@/app/dashboard/messaging-actions"

export default function DashboardLiveSync() {
  const router = useRouter()
  const prevSigRef = useRef<string | null>(null)

  useEffect(() => {
    let mounted = true

    const checkPulse = async () => {
      try {
        const res = await getDashboardLivePulse()
        if (!mounted || !res) return

        if (
          prevSigRef.current !== null &&
          prevSigRef.current !== res.signature
        ) {
          router.refresh()
        }

        prevSigRef.current = res.signature
      } catch {
        // Ignore transient network hiccups
      }
    }

    checkPulse()

    const supabase = createClient()
    const channel = supabase
      .channel("ss-dashboard-global-sync")
      .on("broadcast", { event: "dashboard-update" }, () => {
        checkPulse()
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "applications",
        },
        () => {
          checkPulse()
        }
      )
      .subscribe()

    const intervalId = setInterval(() => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return
      }
      checkPulse()
    }, 8000)

    return () => {
      mounted = false
      clearInterval(intervalId)
      supabase.removeChannel(channel)
    }
  }, [router])

  // Silent background refresh only; visual unread counts live in SecureChatDock
  return null
}

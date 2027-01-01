"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { adoptRecoverySession } from "@/app/actions/portal";

// The password-reset link arrives as /reset-password#access_token=…&refresh_token=…&type=recovery.
// The fragment never reaches the server, so this hands it over once, clears it from the address
// bar and reloads the page signed in. Shows `fallback` (the "link expired" text) otherwise.
export function RecoveryFromLink({ fallback, working }: { fallback: React.ReactNode; working: string }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "none">("checking");
  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    const access = p.get("access_token"), refresh = p.get("refresh_token");
    history.replaceState(null, "", window.location.pathname + window.location.search);
    (async () => {
      const ok = !!access && !!refresh && p.get("type") === "recovery" && (await adoptRecoverySession(access, refresh).catch(() => false));
      if (ok) router.refresh(); else setState("none");
    })();
  }, [router]);
  return state === "checking" ? <p className="text-center text-sm text-muted">{working}</p> : <>{fallback}</>;
}

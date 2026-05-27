import { useCallback, useEffect, useState } from "react";
import { RefreshCw, TerminalSquare } from "lucide-react";

import type { SidecarStatus as SidecarHealth } from "@/lib/playwrightSidecar";
import {
  formatSidecarStatus,
  type SidecarStatusTone,
} from "@/lib/playwrightSidecar";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

const toneClasses: Record<SidecarStatusTone, string> = {
  checking: "bg-yellow-500",
  connected: "bg-emerald-500",
  unavailable: "bg-muted-foreground",
};

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Could not reach extension background";
}

export function PlaywrightSidecarStatus() {
  const [status, setStatus] = useState<SidecarHealth | null>(null);
  const [checking, setChecking] = useState(true);

  const refresh = useCallback(async () => {
    setChecking(true);

    try {
      const response = (await chrome.runtime.sendMessage({
        type: "CHECK_PLAYWRIGHT_SIDECAR",
      })) as SidecarHealth;
      setStatus(response);
    } catch (error) {
      setStatus({
        available: false,
        error: getErrorMessage(error),
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const presentation = formatSidecarStatus(status, checking);

  return (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-secondary/30 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-background">
          <TerminalSquare className="h-3.5 w-3.5 text-muted-foreground" />
          <span
            className={cn(
              "absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-background",
              toneClasses[presentation.tone],
              checking && "animate-pulse"
            )}
          />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-foreground">
            Playwright {presentation.label}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {presentation.detail}
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0 rounded-lg"
        onClick={refresh}
        disabled={checking}
        aria-label="Refresh Playwright sidecar status"
        title="Refresh sidecar status"
      >
        <RefreshCw className={cn("h-3.5 w-3.5", checking && "animate-spin")} />
      </Button>
    </div>
  );
}

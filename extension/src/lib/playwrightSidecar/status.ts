import type { SidecarStatus } from "./client";

export type SidecarStatusTone = "checking" | "connected" | "unavailable";

export interface SidecarStatusPresentation {
  label: string;
  detail: string;
  tone: SidecarStatusTone;
}

export function formatSidecarStatus(
  status: SidecarStatus | null,
  checking = false
): SidecarStatusPresentation {
  if (checking) {
    return {
      label: "Checking",
      detail: "Looking for the local Playwright sidecar",
      tone: "checking",
    };
  }

  if (status?.available) {
    const service = status.service ?? "playwright-sidecar";

    return {
      label: "Connected",
      detail: status.version ? `${service} ${status.version}` : service,
      tone: "connected",
    };
  }

  return {
    label: "Not running",
    detail: "Start the sidecar on 127.0.0.1:32123",
    tone: "unavailable",
  };
}

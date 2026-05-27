import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatSidecarStatus } from "../../src/lib/playwrightSidecar/status.ts";

describe("formatSidecarStatus", () => {
  it("shows a checking state while the sidecar request is in flight", () => {
    assert.deepEqual(formatSidecarStatus(null, true), {
      label: "Checking",
      detail: "Looking for the local Playwright sidecar",
      tone: "checking",
    });
  });

  it("shows the sidecar version when available", () => {
    assert.deepEqual(
      formatSidecarStatus({
        available: true,
        service: "playwright-sidecar",
        version: "0.1.0",
      }),
      {
        label: "Connected",
        detail: "playwright-sidecar 0.1.0",
        tone: "connected",
      }
    );
  });

  it("shows a start prompt when unavailable", () => {
    assert.deepEqual(
      formatSidecarStatus({
        available: false,
        error: "Failed to fetch",
      }),
      {
        label: "Not running",
        detail: "Start the sidecar on 127.0.0.1:32123",
        tone: "unavailable",
      }
    );
  });
});

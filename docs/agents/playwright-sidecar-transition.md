# Playwright Sidecar Transition

## Goal

Move Openmation replay from selector-heavy extension code toward a local Playwright-controlled browser flow. The extension should remain the user-facing control surface, but recording, replay, and debugging should be driven by Playwright where possible.

The immediate problem is that the local/non-AI replay path does not have enough stable context to choose the same element the user chose during recording. On dynamic apps like GitHub, a recording can click `ISSUE_TEMPLATE`, but replay can resolve the selector or coordinates to `workflows` after layout, focus, or DOM state changes.

## Current Branch Status

The first sidecar slice exists at `playwright-sidecar/`.

Implemented:

- local HTTP server
- `GET /health`
- `GET /local/playwright/health`
- `POST /replay`
- `POST /local/playwright/replay`
- manual Playwright replay runner for `click`, `fill`, `press`, `select`, `navigate`, and `wait`
- optional Playwright trace output through the `trace` request flag

Not implemented yet:

- extension-side health detection
- extension-side replay routing to the sidecar
- Playwright/codegen-style recording
- shared automation schema changes for Playwright actions

## Current Execution Flow

### Recording

1. The popup or page panel sends `START_RECORDING` to `extension/src/background/index.ts`.
2. The background service worker creates `activeRecordingSession`, stores basic recording state, injects the content script if needed, then sends `START_RECORDING` to the tab.
3. `extension/src/content/recorder.ts` attaches DOM listeners for clicks, mouse, input, keyboard, focus, blur, submit, and scroll.
4. Each interaction becomes a `RecordedEvent` with selector data, coordinates, scroll position, element text, attributes, and optional AI context.
5. The content script sends `EVENT_RECORDED` messages to the background worker so the panel can show progress and the background has a fallback copy.
6. When the user stops with a name, the background asks the content script for final data with `STOP_RECORDING`.
7. The background saves the automation locally and posts it to `POST /api/automations` for sharing.
8. `backend/src/routes/automations.ts` validates the request and stores the automation JSON through `backend/src/db.ts`.

### Replay

1. The popup/background calls `RUN_AUTOMATION`.
2. `extension/src/background/executor.ts` opens the `automation.startUrl` in a tab or uses the active tab.
3. The background sends `RUN_AUTOMATION` to the content script.
4. `extension/src/content/replayer.ts` tries to find each target element.
5. If AI is enabled and the event has AI context, replay asks the background for `AI_FIND_ELEMENT`.
6. If AI is disabled or confidence is too low, replay falls back to selectors, text, element coordinates, and local heuristics.
7. The content script dispatches DOM events and reports progress through `AUTOMATION_PROGRESS` and `AUTOMATION_COMPLETE`.

## Why The Current Debugging Path Is Fragile

The extension-only local replay path is trying to rebuild browser automation from inside the page. That has hard limits:

- Generated selectors can be valid but still point to the wrong repeated row or tree item.
- Coordinates drift when sidebars expand, fonts load, sticky headers move, or folders open.
- DOM events dispatched by a content script are not always equivalent to real trusted input.
- Single page apps can mutate between record and replay without a full navigation.
- The current saved event list can be smaller than the live recording panel if merge, checkpoint filtering, or content-script teardown drops context.
- Local replay does not get Playwright-style actionability checks, auto-waits, accessible locators, or trace output.

The result is a long debugging loop: improve selectors, rebuild the extension, manually replay, inspect the wrong click, and repeat. That path can improve narrow cases, but it is not a strong foundation for robust replay.

## Proposed Direction

Use a local sidecar process that owns Playwright. The sidecar should expose an HTTP or WebSocket API. The extension becomes a controller/UI that starts recording, stops recording, starts replay, shows status, and opens results.

Because Openmation is a monorepo, the sidecar should be a root-level workspace/package, not code hidden under `backend/src/`. Treat `backend/`, `extension/`, `website/`, and the planned `playwright-sidecar/` as sibling workspaces with clear boundaries.

High-level target flow:

1. User starts recording from the extension.
2. Extension asks the local sidecar to start a Playwright browser context.
3. Sidecar records actions using Playwright locator/codegen-style mechanisms and stores richer action records.
4. User stops recording.
5. Sidecar returns a Playwright-oriented automation model plus optional extension metadata.
6. Backend stores that model as the canonical replay representation.
7. User starts replay.
8. Sidecar launches or reuses a Playwright browser and executes the automation.
9. Sidecar streams progress, errors, screenshots, and traces back to the extension.

## What To Borrow From Playwright Codegen

Do not try to literally run the Playwright CLI inside the extension. Playwright codegen is Node-side tooling that controls a browser through the Chrome DevTools Protocol. It observes real browser input and produces locator-based actions.

Useful mechanisms to replicate or wrap:

- Prefer role, text, label, placeholder, alt text, title, and test-id locators over CSS path selectors.
- Generate multiple candidate locators and rank by uniqueness and resilience.
- Auto-wait for actionability before click, fill, select, hover, and key actions.
- Save traces, screenshots, and action logs for debugging failed replay.
- Preserve frame/page context, navigation waits, popups, downloads, and redirects.

## Proposed Components

### Local Sidecar

Likely location: `playwright-sidecar/` at the repository root, beside `backend/`, `extension/`, and `website/`.

Responsibilities:

- Start and stop Playwright browser contexts.
- Record user actions into a Playwright-oriented action model.
- Replay actions with Playwright locators and auto-waits.
- Emit progress events.
- Produce traces/screenshots for debugging.
- Keep local-only browser control out of the deployed `backend/` path.

### Extension Bridge

Likely files:

- `extension/src/background/index.ts`
- `extension/src/background/executor.ts`
- popup/panel components that start and stop recording/replay

Responsibilities:

- Detect whether the local sidecar is available.
- Send record/replay commands to the sidecar.
- Show connection, recording, replay, and failure state.
- Fall back gracefully if the sidecar is not running.

### Automation Model

The current `Automation.events` model can stay for compatibility, but the sidecar path needs a richer representation.

Proposed direction:

```ts
interface PlaywrightAction {
  id: string;
  type: "click" | "fill" | "press" | "select" | "check" | "uncheck" | "navigate" | "wait";
  locator: {
    primary: string;
    alternatives: string[];
    reason?: string;
  };
  value?: string;
  url?: string;
  frame?: string;
  timeoutMs?: number;
  recordedAt: number;
  debug?: {
    screenshotPath?: string;
    domSnapshotPath?: string;
    notes?: string[];
  };
}
```

The exact type can change during implementation, but the important shift is from "raw browser event plus selector" to "semantic Playwright action plus robust locator candidates".

## Migration Plan

1. Add a root-level `playwright-sidecar/` workspace with a health endpoint, for example `GET /local/playwright/health`.
2. Add extension-side detection for the sidecar and show whether Playwright mode is available.
3. Add a minimal Playwright replay proof of concept for a hand-written action list.
4. Add recording support that captures Playwright actions and locator candidates.
5. Store both the existing `events` model and the new Playwright action model during the transition.
6. Add replay selection:
   - Use Playwright mode when local sidecar is available and the automation has Playwright actions.
   - Use existing extension replay for old automations or browser-extension-only environments.
7. Add trace/screenshot links for failed replay.
8. Once Playwright replay is stable, reduce extension-only selector heuristics to compatibility code.

## Debugging Checkpoints

When debugging this branch, check these in order:

1. Sidecar availability: can the extension reach the local health endpoint?
2. Browser ownership: is the replay running in the Playwright browser or a normal Chrome tab?
3. Action model: does the saved automation include Playwright actions, not only legacy `RecordedEvent` entries?
4. Locator quality: does each action have a role/text/label locator before CSS or coordinate fallbacks?
5. Actionability: does replay wait for visibility, stability, enabled state, and navigation?
6. Trace output: does a failed replay leave enough screenshots/logs to inspect the wrong step?

## Non-Goals For The First Pass

- Do not remove the existing extension recorder/replayer immediately.
- Do not require AI API keys for local Playwright replay.
- Do not make the deployed backend depend on a browser runtime.
- Do not attempt to support every Playwright codegen feature in the first implementation.

## Open Questions

- Should the root-level sidecar workspace be named `playwright-sidecar/`, `sidecar/`, or something else before implementation starts?
- Should Playwright recording open a new browser window, connect to the user's existing Chrome profile, or support both?
- Should shared automations store Playwright traces, or should traces remain local-only debugging artifacts?
- What is the minimum extension UI needed to make sidecar connection state obvious?

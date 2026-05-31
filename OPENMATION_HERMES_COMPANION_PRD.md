# Openmation Hermes Companion PRD

Status: proposed
Scope: replace standalone brittle local replay with a Hermes-native companion design
Primary goal: keep Openmation's workflow product idea, but let Hermes handle agent reasoning, browser automation, memory, and long-running execution.

## 1. Executive Summary

Openmation should become a Chrome companion for Hermes Agent instead of trying to be a full standalone recorder/replayer.

The extension remains valuable as the user's browser-side surface:

- It sees the current tab with user-granted browser permissions.
- It records user demonstrations as workflow examples.
- It exposes tab chat, workflow shortcuts, approvals, progress, and corrections.
- It can collect visible page structure, screenshots, console/network context, and user gestures.

Hermes becomes the agent brain:

- It stores conversations, memory, learned workflows, and execution traces.
- It plans how to repeat a workflow from a demonstration.
- It uses browser tools, local Chromium/CDP, hosted browser providers, or future extension-provided actions to operate.
- It owns model configuration, BYOK providers, skills, and long-running sessions.

This is closer to the Claude in Chrome product shape: a browser extension that can read, click, navigate, record workflows, and connect to a larger assistant runtime. The important difference is that Openmation should stay provider-neutral and Hermes-native.

## 2. Grounding Truth

These are the facts this design is anchored on.

### Hermes Already Has Browser Automation Primitives

Hermes Agent documents a browser automation feature set with multiple backends, including Browserbase, Browser Use, Firecrawl, Camofox, local Chromium-family CDP, and local browser mode. It also describes pages as accessibility-tree snapshots with ref IDs for interactive elements, plus vision analysis for cases where text snapshots are insufficient.

Source:
https://github.com/NousResearch/hermes-agent/blob/main/website/docs/user-guide/features/browser.md

Design implication:
Openmation should not rebuild a full browser agent from selectors alone. The extension should provide richer browser context to Hermes and let Hermes decide actions.

### Hermes Has Integration Surfaces For External Clients

Hermes documents three integration protocols: ACP over stdio, TUI gateway JSON-RPC over stdio/WebSocket, and an OpenAI-compatible HTTP API server with SSE events. The API server exposes `/v1/chat/completions`, `/v1/responses`, `/v1/runs`, `/v1/runs/{id}/events`, `/v1/runs/{id}/approval`, `/v1/capabilities`, and session APIs.

Sources:
https://github.com/NousResearch/hermes-agent/blob/main/website/docs/developer-guide/programmatic-integration.md
https://github.com/NousResearch/hermes-agent/blob/main/website/docs/user-guide/features/api-server.md

Design implication:
V1 should use Hermes HTTP on localhost because it is easiest to integrate, test, and explain. A native messaging bridge or TUI gateway adapter can come later if HTTP/CORS/auth becomes limiting.

### Chrome Extensions Can Use CDP Through `chrome.debugger`

Chrome documents `chrome.debugger` as an alternate transport for Chrome DevTools Protocol. It can attach to tabs, send CDP commands, and access domains including Accessibility, DOM, DOMSnapshot, Input, Network, Page, Runtime, and others. It requires the `"debugger"` permission.

Source:
https://developer.chrome.com/docs/extensions/reference/api/debugger

Design implication:
The highest-fidelity browser-side "eyes" should come from CDP where allowed, not pure DOM scraping. The extension can collect accessibility nodes, layout rectangles, DOM snapshots, console/network state, and potentially dispatch browser-level input when the user grants control.

### CDP Can Provide Accessibility, Layout, And Input Ground Truth

CDP documents:

- `Accessibility.getFullAXTree`: fetches the accessibility tree.
- `DOMSnapshot.captureSnapshot`: returns DOM, layout, styles, rectangles, and flattened Shadow DOM details.
- `Input.dispatchMouseEvent` / `Input.dispatchKeyEvent`: dispatch browser-level input events to the page.

Sources:
https://chromedevtools.github.io/devtools-protocol/tot/Accessibility/
https://chromedevtools.github.io/devtools-protocol/tot/DOMSnapshot/
https://chromedevtools.github.io/devtools-protocol/tot/Input/

Design implication:
For visible element packets, prefer a fused model:

- Accessibility tree for role/name/state.
- DOMSnapshot/layout rects for screen position and visibility.
- Screenshot/vision for visual-only UI.
- User event trace for what the user actually clicked or typed.

### Native Messaging Is The Durable Local App Bridge

Chrome native messaging lets extensions exchange JSON messages with a native application over stdin/stdout. Chrome starts the native messaging host as a separate process, and the extension must declare `"nativeMessaging"`. Content scripts cannot call native messaging directly; they must message the service worker or extension page.

Source:
https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging

Design implication:
V1 can start with localhost HTTP to Hermes. If we later ship an installer that configures Hermes locally, native messaging is the more Chrome-native long-term bridge.

### Claude In Chrome Validates The Product Pattern

Anthropic documents Claude in Chrome as a Chrome extension that lets Claude read, click, and navigate websites alongside the user, with a side panel UI. It also documents workflow recording, scheduled shortcuts, console log access, and ask-before-acting permissions. Its permission guide warns that unattended acting increases prompt injection risk and recommends action-level/site-level approval controls.

Sources:
https://support.claude.com/en/articles/12012173-get-started-with-claude-in-chrome
https://support.claude.com/en/articles/12902446-claude-in-chrome-permissions-guide

Design implication:
The product shape is valid, but Openmation should not copy implementation details we cannot inspect. We should copy the user-facing safety model: visible side panel, ask before acting, site permissions, stop button, permission history, and explicit workflow recording.

## 3. Problem Statement

The current local replay path is brittle because it treats recorded selectors and DOM events as the source of truth. In real pages:

- Multiple elements share the same class or href.
- DOM structure shifts across screen widths and sessions.
- GitHub-style UIs expose similar sidebar and main-pane elements.
- Navigation can abort or race with clicks.
- Logged-in state is hard to reuse in fresh automation browsers.
- Pure HTML snapshots miss what is visible, important, or user-intended.

Playwright helped with execution mechanics, but it did not solve the core product problem: the system needs interpretation, memory, recovery, and context. That is agent work.

## 4. Product Goals

1. Preserve the workflow concept.
   Users should still demonstrate a browser task once and ask the assistant to repeat it later.

2. Make workflows AI-native.
   A saved workflow is not just a replay script. It is a demonstration, goal, constraints, examples, corrections, and a history of successful executions.

3. Reuse the user's real browser context.
   The extension observes and controls the active tab with user permission, so login state and current page context are available.

4. Keep BYOK viable.
   For early users, Hermes can run with user-provided model/provider credentials. Later, Openmation can add hosted billing or a managed gateway.

5. Make the browser experience inspectable.
   Users should see what the agent sees, what it plans, what it is about to do, and what it did.

6. Avoid building a second Hermes.
   Openmation should not own model routing, memory, skill execution, or full agent orchestration when Hermes already provides those surfaces.

## 5. Non-Goals

- No standalone deterministic selector replay as the main product direction.
- No Playwright sidecar as the primary V1 architecture.
- No payment or hosted model billing in this slice.
- No automatic action on sensitive sites without explicit user approval.
- No attempt to reverse engineer Claude's private extension internals.
- No hidden background browsing. The user should be able to supervise.

## 6. Target Users

### Early Builder

A developer or operator who already runs local tools, can configure Hermes, and wants reusable browser workflows.

Needs:

- Connect extension to local Hermes.
- Record a workflow by clicking through it.
- Ask follow-up questions about the current tab.
- Debug why a workflow failed.

### Repetitive Web Operator

A user who repeats tasks across dashboards, GitHub, CRMs, admin tools, or docs.

Needs:

- Save a shortcut from a demonstration.
- Run the shortcut later with new input.
- Review planned actions before execution.
- Correct the assistant when it chooses the wrong element.

### Future Managed User

A user who does not want to configure local providers or Hermes manually.

Needs:

- Install extension.
- Sign in to Openmation.
- Use hosted Hermes/model credits.
- Keep strong privacy and site permission controls.

## 7. Product Surface

### Extension Side Panel

The side panel is the main UI, not the small popup.

Primary sections:

- Connection status: Hermes connected, unavailable, wrong key, wrong version.
- Current tab chat: ask about this page, summarize, extract, compare, debug.
- Workflow recorder: start/stop recording, name workflow, add intent, save.
- Workflow library: run, edit, schedule later, see last outcome.
- Execution monitor: plan, current step, visible target, approval requests, stop.
- Memory/corrections: "When I say X on this site, choose Y".

### Page Overlay

The overlay gives the user confidence during recording/execution.

Elements:

- Recording indicator.
- Highlight around the element being recorded or proposed.
- Agent cursor/target ring during execution.
- Confirmation bubble for high-risk actions.
- Stop button.

### Hermes Connection Settings

V1 settings:

- Hermes base URL, default `http://127.0.0.1:8642`.
- API key, stored locally in Chrome extension storage.
- Connection test using `/health` and `/v1/capabilities`.
- Optional session key prefix.

Later settings:

- Native messaging mode.
- Managed Openmation cloud account.
- Per-site permission policy.

## 8. Architecture

### Recommended V1 Architecture

```
Chrome tab
  |
  | user clicks / page state / screenshots / console
  v
Openmation extension
  - side panel UI
  - content script recorder
  - CDP observer via chrome.debugger
  - tab permission manager
  - HermesBridge HTTP client
  |
  | localhost HTTP + SSE
  v
Hermes Agent
  - sessions
  - memory
  - model/provider config
  - workflow reasoning
  - browser tools
  - approval events
```

### Why HTTP First

HTTP is the fastest integration path because Hermes already documents an API server and OpenAI-compatible endpoints. The extension can call Hermes directly only if CORS is enabled for the extension origin. If direct extension-to-Hermes CORS is too awkward, add a tiny local bridge process later.

### Why Native Messaging Later

Native messaging is better for packaged local installs because it avoids exposing CORS broadly and gives Chrome a formal local-app channel. It adds installer complexity, so it should not block the first proof.

### Why CDP Observer First, CDP Input Later

Reading tab state through CDP is high value and comparatively safer. Taking actions through CDP should be gated behind explicit permissions, because `chrome.debugger` is powerful and can mutate the page.

## 9. Core Data Contracts

### Tab Context Packet

Sent from extension to Hermes when the user chats or runs a workflow.

```json
{
  "type": "tab_context",
  "tab": {
    "id": 123,
    "url": "https://github.com/org/repo/pull/3027",
    "title": "Pull request #3027",
    "origin": "https://github.com"
  },
  "viewport": {
    "width": 1440,
    "height": 900,
    "scrollX": 0,
    "scrollY": 320,
    "deviceScaleFactor": 2
  },
  "visibleElements": [
    {
      "id": "ve_12",
      "role": "link",
      "name": "#3027",
      "text": "#3027",
      "href": "https://github.com/org/repo/pull/3027",
      "rect": { "x": 560, "y": 351, "w": 47, "h": 19 },
      "visible": true,
      "clickable": true,
      "source": "accessibility+layout"
    }
  ],
  "screenshot": {
    "mime": "image/png",
    "dataUrl": "data:image/png;base64,...",
    "redacted": false
  },
  "console": {
    "errors": [],
    "warnings": []
  }
}
```

### Workflow Demonstration

Saved when a user records a task.

```json
{
  "id": "wf_123",
  "name": "Open latest PR and inspect changed file",
  "sitePatterns": ["https://github.com/*"],
  "intent": "Navigate through a repo PR and inspect a specific file/line.",
  "inputs": [
    { "name": "repoUrl", "type": "url", "required": true },
    { "name": "pullRequestNumber", "type": "string", "required": false }
  ],
  "demonstration": {
    "events": [
      {
        "kind": "click",
        "timeMs": 1200,
        "target": {
          "role": "link",
          "name": "Pull requests",
          "text": "Pull requests",
          "rect": { "x": 210, "y": 84, "w": 110, "h": 32 }
        },
        "page": {
          "url": "https://github.com/org/repo"
        }
      }
    ],
    "snapshots": []
  },
  "agentInstructions": [
    "Prefer visible role/name matches before CSS selectors.",
    "If multiple elements match, ask or use the one in the same navigation region as the demonstration."
  ],
  "memoryPolicy": {
    "saveCorrections": true,
    "siteScoped": true
  }
}
```

### Action Proposal

Hermes sends this when it wants the extension to perform or approve an action in the current tab.

```json
{
  "type": "action_proposal",
  "runId": "run_123",
  "actionId": "act_7",
  "description": "Click the Use Cases navigation link",
  "target": {
    "visibleElementId": "ve_44",
    "role": "link",
    "name": "Use Cases",
    "rect": { "x": 1027, "y": 72, "w": 116, "h": 36 }
  },
  "risk": "low",
  "requiresApproval": false
}
```

### Action Result

```json
{
  "type": "action_result",
  "runId": "run_123",
  "actionId": "act_7",
  "status": "success",
  "after": {
    "url": "https://www.openmation.dev/#use-cases",
    "scrollY": 1180
  }
}
```

## 10. Workflow Lifecycle

### Record

1. User clicks "Record workflow" in side panel.
2. Extension starts capturing user gestures and periodic tab context.
3. Each click/input is enriched with accessibility role/name, text, rect, href, DOM hints, and screenshot crop.
4. User stops recording.
5. Extension asks for workflow name and optional intent.
6. Extension sends the demonstration to Hermes.
7. Hermes summarizes the workflow, extracts variables, and saves it.

### Run

1. User clicks a saved workflow shortcut.
2. Extension sends current tab context and workflow ID to Hermes.
3. Hermes creates a run and returns a plan.
4. Extension displays the plan and asks for approval if needed.
5. Hermes executes step by step.
6. For each browser-side action, the extension highlights the target and either performs it or asks the user.
7. Extension sends action results and updated context back to Hermes.
8. Hermes completes, asks for correction, or marks the run failed with a reason.

### Correct

1. User says "Wrong file, click ISSUE_TEMPLATE instead".
2. Extension sends correction, current context, and prior failed action to Hermes.
3. Hermes updates the workflow memory.
4. Next run uses the correction.

## 11. Permissions And Safety

### Permission Levels

- Observe current tab: read visible elements, URL, title, screenshot, console.
- Act on current tab: click, type, scroll, navigate.
- Always allow on site: repeated low-risk actions on trusted origins.
- Sensitive site mode: ask before every action.

### Default Policy

- Ask before acting on a new site.
- Always show a stop button during execution.
- Never auto-submit payment, password, 2FA, destructive admin, or legal/medical/financial forms.
- Redact password fields and likely secrets from snapshots.
- Store API keys only in extension local storage or Hermes config, never in workflow content.

### Why This Matters

The Claude in Chrome permission guide explicitly warns that "Act without asking" increases prompt injection risk. Openmation should assume prompt injection is normal browser terrain and design visible approvals from day one.

## 12. MVP Scope

### MVP 1: Hermes Connection And Tab Chat

Build:

- Side panel replaces popup as primary UI.
- Connect to local Hermes API server.
- Health/capabilities check.
- Send current tab context to Hermes.
- Render streamed answer/events from Hermes.
- Basic screenshot and visible text/links packet.

Success:

- User can ask "summarize this page" from the extension.
- User can ask "what links are visible?" and Hermes answers from extension-provided context.

### MVP 2: Workflow Demonstration Capture

Build:

- Recording mode in side panel.
- Capture clicks, text input, scrolls, navigation, and target metadata.
- Generate a saved workflow draft.
- Send demonstration to Hermes for summary and variable extraction.
- Store workflow locally first, then Hermes-backed once stable.

Success:

- User can record a simple GitHub or Openmation.dev workflow and see a meaningful workflow summary.

### MVP 3: Agent-Guided Workflow Run

Build:

- Run saved workflow through Hermes.
- Extension provides fresh tab context at each step.
- Hermes proposes actions.
- Extension highlights target and executes low-risk actions after permission.
- Run history records success/failure and correction notes.

Success:

- A workflow can run against a slightly changed page without relying on a single brittle selector.

### MVP 4: Memory And Corrections

Build:

- User correction UI.
- Site-scoped memory notes.
- Failed action replay context.
- Hermes session key per site/workflow/user.

Success:

- A user correction changes future behavior for the workflow.

## 13. Implementation Plan

### Phase 0: Freeze Playwright Sidecar Direction

Decision:

- Keep Playwright sidecar notes as historical context.
- Do not expand Playwright replay as the main path.
- Leave existing code only if it does not block the Hermes companion work.

Deliverable:

- A short root/agent note saying the active direction is Hermes companion.

### Phase 1: Add Hermes Bridge

Files likely needed:

- `extension/src/lib/hermes/client.ts`
- `extension/src/lib/hermes/types.ts`
- `extension/src/lib/hermes/errors.ts`
- `extension/src/background/hermesBridge.ts`
- `extension/src/popup` or side panel components for connection state.

Behavior:

- `GET /health`
- `GET /v1/capabilities`
- `POST /v1/chat/completions` or `POST /api/sessions/{id}/chat/stream`
- SSE stream handling where available.

Test:

- Client maps health success/failure.
- Client includes bearer token.
- Client handles Hermes unavailable.
- UI shows connected/unavailable/key error.

### Phase 2: Build Browser Observer

Files likely needed:

- `extension/src/background/debugger/attach.ts`
- `extension/src/background/debugger/accessibility.ts`
- `extension/src/background/debugger/domSnapshot.ts`
- `extension/src/background/tabContext.ts`
- `extension/src/content/visibleText.ts`

Behavior:

- Request debugger permission only when the user enables enhanced observation.
- Attach to active tab.
- Fetch accessibility tree and DOMSnapshot.
- Merge into a compact visible element packet.
- Fall back to content script DOM extraction when CDP is unavailable.

Test:

- Merges role/name/text/rect into stable visible element records.
- Filters hidden/offscreen/non-interactive noise.
- Handles pages where debugger attach fails.

### Phase 3: Side Panel Tab Chat

Files likely needed:

- `extension/src/sidepanel/App.tsx`
- `extension/src/sidepanel/components/ConnectionCard.tsx`
- `extension/src/sidepanel/components/ChatThread.tsx`
- `extension/src/sidepanel/components/ContextPreview.tsx`

Behavior:

- User types a prompt about current tab.
- Extension sends prompt + tab context to Hermes.
- Stream response and tool/status events.
- Show source context count: visible elements, screenshot, console errors.

Test:

- Renders streaming tokens.
- Handles stopped run.
- Handles unavailable Hermes.

### Phase 4: Workflow Recorder V2

Files likely needed:

- `extension/src/workflows/recordingSession.ts`
- `extension/src/workflows/demonstrationTypes.ts`
- `extension/src/workflows/targetSnapshot.ts`
- `extension/src/sidepanel/components/WorkflowRecorder.tsx`

Behavior:

- Capture intent, events, target metadata, and snapshots.
- Include user-visible labels and rects, not only CSS selectors.
- Save draft locally.
- Send to Hermes for "workflow draft analysis".

Test:

- Click target includes role/name/text/rect/href where available.
- Input target redacts passwords.
- Recording survives navigation.

### Phase 5: Agent-Guided Execution

Files likely needed:

- `extension/src/workflows/runController.ts`
- `extension/src/workflows/actionProposal.ts`
- `extension/src/content/actionOverlay.ts`
- `extension/src/background/actionExecutor.ts`

Behavior:

- Hermes proposes the next action.
- Extension highlights the target.
- Extension asks approval based on site/risk policy.
- Extension executes click/type/scroll/navigate in current tab.
- Extension sends results and fresh context back.

Test:

- Approval required on first site.
- Stop cancels active run.
- Failed target produces correction prompt.
- Run history shows accurate step counts and errors.

## 14. Design Decisions

### Use Visible Element IDs, Not CSS Selectors, As The Main Agent Contract

Selectors can stay as hints, but the agent-facing contract should be role/name/text/rect/source. This matches how Hermes browser snapshots and accessibility-driven tools are designed.

### Use The Extension For Current-Browser Context

This solves the login problem better than opening fresh Playwright browsers. The user's active Chrome session is the truth.

### Use Hermes For Memory, Not Extension Storage

The extension can cache workflow cards for responsiveness, but long-term memory and learned corrections should live with Hermes so they are available across sessions and future clients.

### Keep Control Actions Permissioned

Observation and action are separate toggles. Users can allow chat/summarization without allowing the agent to click.

### Prefer Side Panel Over Popup

Popup windows are too small and transient for workflow execution, chat, logs, approvals, and progress. A side panel matches the Claude in Chrome pattern and keeps the user in the tab.

## 15. Open Questions

1. Should Openmation call Hermes `/v1/chat/completions`, `/v1/runs`, or `/api/sessions/{id}/chat/stream` first?

Recommended answer:
Start with `/api/sessions/{id}/chat/stream` if we want Hermes-native sessions and event streams. Use `/v1/chat/completions` only for simplest compatibility checks.

2. Should the extension directly execute CDP input actions?

Recommended answer:
Not in MVP 1. Start with observation and chat. Add action execution in MVP 3 with explicit permission.

3. Where do workflows live?

Recommended answer:
Drafts live in extension local storage for MVP 2. Canonical workflows live in Hermes once the save/load contract is stable.

4. How much screenshot data should be sent?

Recommended answer:
Send screenshots only when the user asks for visual understanding or when the visible element packet is insufficient. Prefer compact metadata first.

5. Is a local Openmation bridge needed?

Recommended answer:
Not initially. Try direct extension-to-Hermes HTTP with explicit CORS for the extension origin. Add native messaging bridge if setup or security becomes painful.

## 16. Validation Plan

### Research Validation

- Confirm Hermes API server behavior locally:
  - `GET http://127.0.0.1:8642/health`
  - `GET http://127.0.0.1:8642/v1/capabilities`
  - streaming chat endpoint selected for V1
- Confirm Chrome extension can attach to a tab with `chrome.debugger` and fetch:
  - `Accessibility.getFullAXTree`
  - `DOMSnapshot.captureSnapshot`
  - console/network state if needed

### Product Validation

Use three workflows:

1. Openmation.dev nav links:
   - Record clicking Overview, Features, How it Works, Use Cases.
   - Agent should identify links by visible name/role, not shared class.

2. GitHub repo navigation:
   - Record opening `.github/ISSUE_TEMPLATE`.
   - Agent should distinguish sidebar tree from main file list.

3. Pull request inspection:
   - Record opening a PR, selecting a changed file, highlighting a line.
   - Agent should recover when layout changes.

### Technical Validation

- Unit test Hermes client.
- Unit test visible element packet generation.
- Unit test recording target enrichment.
- Integration smoke test against a running Hermes server.
- Manual test with side panel on GitHub and Openmation.dev.

## 17. Risks And Mitigations

### Risk: `chrome.debugger` Permission Scares Users

Mitigation:
Make enhanced observation optional, explain why it is needed, and support a lower-permission mode with content scripts plus screenshots.

### Risk: Direct Browser-To-Hermes CORS Is Awkward

Mitigation:
Use narrow `API_SERVER_CORS_ORIGINS` for the extension origin during dev. Add native messaging or a small local bridge for packaged installs.

### Risk: Prompt Injection From Web Pages

Mitigation:
Treat page content as untrusted. Require approvals for sensitive actions. Keep a visible action plan and stop button.

### Risk: Hermes API Surface Changes

Mitigation:
Create a small `HermesBridge` interface in the extension. Keep endpoint-specific logic isolated.

### Risk: Workflows Become Too Fuzzy

Mitigation:
Store concrete demonstrations, screenshots, visible element metadata, and corrections. Ask the user to resolve ambiguity instead of guessing silently.

## 18. Success Criteria

### V1 Success

- User connects extension to local Hermes.
- User chats with Hermes about current tab.
- User records a workflow demonstration with enriched targets.
- User saves the workflow draft.

### V2 Success

- User runs a saved workflow through Hermes.
- Extension highlights proposed actions.
- Workflow succeeds on a page variant where selector replay would fail.
- User corrections improve future runs.

### Product Success

- Openmation feels like "Hermes in my browser", not a brittle macro recorder.
- Users can understand and supervise what the agent sees and does.
- The extension adds real value even if Hermes already has browser tools, because it brings the user's live browser, login state, UI, and workflow teaching surface.

## 19. Recommended Next Step

Build MVP 1 only:

1. Add a Hermes client in the extension.
2. Add connection settings and health/capabilities UI.
3. Build a basic current-tab context packet using existing content script access.
4. Send tab chat requests to Hermes.
5. Add CDP enhanced observation after the basic Hermes loop works.

Do not start with workflow execution. The first proof should be: "Hermes can talk about and reason over the current tab through Openmation."

That will validate the brain/eyes split before we rebuild workflows on top of it.


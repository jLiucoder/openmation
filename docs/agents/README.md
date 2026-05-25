# Openmation Agent Docs

These docs are for AI agents working on Openmation. Openmation is a monorepo; paths in this folder are relative to the repository root. The docs explain the browser automation architecture, the current debugging state, and the planned switch from extension-only replay to a local Playwright sidecar.

Read in this order:

1. [Playwright Sidecar Transition](playwright-sidecar-transition.md)
   - Current execution flow.
   - Why local/non-AI replay is fragile.
   - Proposed Playwright sidecar architecture.
   - Migration steps and debugging checkpoints.

Keep new agent-facing design notes in this folder. Product-facing docs, public website copy, and user help content should live elsewhere.

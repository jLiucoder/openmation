import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import type { ReplayAction, ReplayRequest, ReplayResult } from "./types.js";

export async function runReplay(
  request: ReplayRequest
): Promise<ReplayResult> {
  const browser = await chromium.launch({
    headless: request.headless ?? false,
    slowMo: request.slowMoMs,
  });

  let context: BrowserContext | undefined;
  let tracePath: string | undefined;
  let actionsCompleted = 0;

  try {
    context = await browser.newContext();

    if (request.trace) {
      tracePath = await createTracePath(request.traceDir);
      await context.tracing.start({
        screenshots: true,
        snapshots: true,
        sources: true,
      });
    }

    const page = await context.newPage();
    await page.goto(request.startUrl, { waitUntil: "domcontentloaded" });

    for (const action of request.actions) {
      await runAction(page, action);
      actionsCompleted += 1;
    }

    if (tracePath) {
      await context.tracing.stop({ path: tracePath });
    }

    return {
      ok: true,
      actionsCompleted,
      ...(tracePath && { tracePath }),
    };
  } catch (error) {
    if (context && tracePath) {
      await context.tracing.stop({ path: tracePath }).catch(() => undefined);
    }
    throw error;
  } finally {
    await browser.close();
  }
}

async function runAction(page: Page, action: ReplayAction): Promise<void> {
  switch (action.type) {
    case "click":
      await page.locator(action.locator).click(toTimeout(action.timeoutMs));
      return;
    case "fill":
      await page
        .locator(action.locator)
        .fill(action.value, toTimeout(action.timeoutMs));
      return;
    case "press":
      await page
        .locator(action.locator)
        .press(action.key, toTimeout(action.timeoutMs));
      return;
    case "select":
      await page
        .locator(action.locator)
        .selectOption(action.values, toTimeout(action.timeoutMs));
      return;
    case "navigate":
      await page.goto(action.url, {
        waitUntil: "domcontentloaded",
        ...toTimeout(action.timeoutMs),
      });
      return;
    case "wait":
      await page.waitForTimeout(action.timeoutMs);
      return;
  }
}

function toTimeout(timeoutMs?: number): { timeout?: number } {
  return timeoutMs === undefined ? {} : { timeout: timeoutMs };
}

async function createTracePath(traceDir?: string): Promise<string> {
  const directory = path.resolve(traceDir ?? "traces");
  await mkdir(directory, { recursive: true });
  return path.join(directory, `replay-${Date.now()}.zip`);
}

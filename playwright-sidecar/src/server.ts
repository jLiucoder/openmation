import http, {
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { URL } from "node:url";
import { runReplay } from "./replay.js";
import type { ReplayAction, ReplayRequest, ReplayRunner } from "./types.js";

const DEFAULT_VERSION = "0.1.0";
const MAX_BODY_BYTES = 1024 * 1024;

interface CreateSidecarServerOptions {
  version?: string;
  replay?: ReplayRunner;
}

export function createSidecarServer(
  options: CreateSidecarServerOptions = {}
): Server {
  const replay = options.replay ?? runReplay;
  const version = options.version ?? DEFAULT_VERSION;

  return http.createServer(async (request, response) => {
    try {
      await handleRequest(request, response, replay, version);
    } catch (error) {
      writeJson(response, 500, {
        ok: false,
        error: error instanceof Error ? error.message : "Internal error",
      });
    }
  });
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  replay: ReplayRunner,
  version: string
): Promise<void> {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  const pathname = normalizePath(url.pathname);

  if (request.method === "OPTIONS") {
    writeCorsHeaders(response);
    response.writeHead(204);
    response.end();
    return;
  }

  if (request.method === "GET" && isHealthPath(pathname)) {
    writeJson(response, 200, {
      ok: true,
      service: "playwright-sidecar",
      version,
    });
    return;
  }

  if (request.method === "POST" && isReplayPath(pathname)) {
    let payload: unknown;
    try {
      payload = await readJsonBody(request);
    } catch (error) {
      writeJson(response, 400, {
        ok: false,
        error: error instanceof Error ? error.message : "Invalid JSON body",
      });
      return;
    }

    let replayRequest: ReplayRequest;
    try {
      replayRequest = parseReplayRequest(payload);
    } catch (error) {
      writeJson(response, 400, {
        ok: false,
        error:
          error instanceof Error ? error.message : "Invalid replay request",
      });
      return;
    }

    try {
      const result = await replay(replayRequest);
      writeJson(response, 200, result);
    } catch (error) {
      writeJson(response, 500, {
        ok: false,
        error: error instanceof Error ? error.message : "Replay failed",
      });
    }
    return;
  }

  if (isHealthPath(pathname) || isReplayPath(pathname)) {
    writeJson(response, 405, {
      ok: false,
      error: "Method not allowed",
    });
    return;
  }

  writeJson(response, 404, {
    ok: false,
    error: "Not found",
  });
}

function normalizePath(pathname: string): string {
  return pathname.endsWith("/") && pathname.length > 1
    ? pathname.slice(0, -1)
    : pathname;
}

function isHealthPath(pathname: string): boolean {
  return pathname === "/health" || pathname === "/local/playwright/health";
}

function isReplayPath(pathname: string): boolean {
  return pathname === "/replay" || pathname === "/local/playwright/replay";
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  let body = "";

  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
      throw new Error("Request body is too large");
    }
  }

  if (!body.trim()) {
    throw new Error("Request body is required");
  }

  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Error("Request body must be valid JSON");
  }
}

export function parseReplayRequest(input: unknown): ReplayRequest {
  if (!isRecord(input)) {
    throw new Error("Replay request must be an object");
  }

  const startUrl = input.startUrl;
  if (typeof startUrl !== "string" || startUrl.trim().length === 0) {
    throw new Error("startUrl must be a non-empty string");
  }
  assertValidUrl(startUrl, "startUrl");

  const actions = input.actions;
  if (!Array.isArray(actions)) {
    throw new Error("actions must be an array");
  }

  return {
    startUrl,
    actions: actions.map(parseReplayAction),
    ...(typeof input.headless === "boolean" && { headless: input.headless }),
    ...(isNonNegativeNumber(input.slowMoMs) && { slowMoMs: input.slowMoMs }),
    ...(typeof input.trace === "boolean" && { trace: input.trace }),
    ...(typeof input.traceDir === "string" && { traceDir: input.traceDir }),
  };
}

function parseReplayAction(input: unknown, index: number): ReplayAction {
  if (!isRecord(input)) {
    throw new Error(`actions[${index}] must be an object`);
  }

  switch (input.type) {
    case "click":
      return {
        type: "click",
        locator: parseLocator(input, index),
        ...parseTimeout(input),
      };
    case "fill":
      if (typeof input.value !== "string") {
        throw new Error(`actions[${index}].value must be a string`);
      }
      return {
        type: "fill",
        locator: parseLocator(input, index),
        value: input.value,
        ...parseTimeout(input),
      };
    case "press":
      if (typeof input.key !== "string" || input.key.trim().length === 0) {
        throw new Error(`actions[${index}].key must be a non-empty string`);
      }
      return {
        type: "press",
        locator: parseLocator(input, index),
        key: input.key,
        ...parseTimeout(input),
      };
    case "select":
      if (
        typeof input.values !== "string" &&
        !(
          Array.isArray(input.values) &&
          input.values.every((value) => typeof value === "string")
        )
      ) {
        throw new Error(
          `actions[${index}].values must be a string or string array`
        );
      }
      return {
        type: "select",
        locator: parseLocator(input, index),
        values: input.values,
        ...parseTimeout(input),
      };
    case "navigate":
      if (typeof input.url !== "string" || input.url.trim().length === 0) {
        throw new Error(`actions[${index}].url must be a non-empty string`);
      }
      assertValidUrl(input.url, `actions[${index}].url`);
      return {
        type: "navigate",
        url: input.url,
        ...parseTimeout(input),
      };
    case "wait":
      if (!isNonNegativeNumber(input.timeoutMs)) {
        throw new Error(
          `actions[${index}].timeoutMs must be a non-negative number`
        );
      }
      return {
        type: "wait",
        timeoutMs: input.timeoutMs,
      };
    default:
      throw new Error(`actions[${index}].type is not supported`);
  }
}

function parseLocator(input: Record<string, unknown>, index: number): string {
  if (typeof input.locator !== "string" || input.locator.trim().length === 0) {
    throw new Error(`actions[${index}].locator must be a non-empty string`);
  }

  return input.locator;
}

function parseTimeout(input: Record<string, unknown>): { timeoutMs?: number } {
  return isNonNegativeNumber(input.timeoutMs)
    ? { timeoutMs: input.timeoutMs }
    : {};
}

function assertValidUrl(value: string, fieldName: string): void {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error();
    }
  } catch {
    throw new Error(`${fieldName} must be a valid http(s) URL`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function writeJson(
  response: ServerResponse,
  statusCode: number,
  body: unknown
): void {
  writeCorsHeaders(response);
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(body));
}

function writeCorsHeaders(response: ServerResponse): void {
  response.setHeader("access-control-allow-origin", "*");
  response.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
  response.setHeader("access-control-allow-headers", "content-type");
}

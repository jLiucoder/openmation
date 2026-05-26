import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createSidecarServer } from "./server.js";
import type { ReplayRequest, ReplayResult } from "./types.js";

describe("sidecar HTTP server", () => {
  let replayRequests: ReplayRequest[] = [];
  let server: ReturnType<typeof createSidecarServer>;
  let baseUrl = "";

  before(async () => {
    replayRequests = [];
    server = createSidecarServer({
      version: "test-version",
      replay: async (request): Promise<ReplayResult> => {
        replayRequests.push(request);
        return {
          ok: true,
          actionsCompleted: request.actions.length,
        };
      },
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });

    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("returns health status", async () => {
    const response = await fetch(`${baseUrl}/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body, {
      ok: true,
      service: "playwright-sidecar",
      version: "test-version",
    });
  });

  it("accepts manual replay requests", async () => {
    const response = await fetch(`${baseUrl}/replay`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        startUrl: "https://example.com",
        actions: [{ type: "click", locator: "text=Docs" }],
        headless: true,
      }),
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body, {
      ok: true,
      actionsCompleted: 1,
    });
    assert.equal(replayRequests.length, 1);
    assert.deepEqual(replayRequests[0], {
      startUrl: "https://example.com",
      actions: [{ type: "click", locator: "text=Docs" }],
      headless: true,
    });
  });

  it("rejects invalid replay payloads", async () => {
    const response = await fetch(`${baseUrl}/replay`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ actions: [] }),
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.ok, false);
    assert.match(body.error, /startUrl/);
  });
});

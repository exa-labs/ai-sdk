import assert from "node:assert/strict";
import test from "node:test";
import { webSearch } from "../dist/index.js";

const input = { query: "AI SDK cancellation" };
const options = { toolCallId: "test-search", messages: [] };
const response = {
  results: [{ title: "Example result", url: "https://example.com" }],
};

test("webSearch rejects a pre-aborted call without calling fetch", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(response));
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    webSearch({ apiKey: "test-api-key" }).execute(input, {
      ...options,
      abortSignal: controller.signal,
    }),
    { name: "AbortError" },
  );
  assert.equal(fetch.mock.callCount(), 0);
});

test("webSearch rejects an in-flight call and forwards the same abort signal", { timeout: 1000 }, async (t) => {
  const controller = new AbortController();
  let finishRequest;
  const fetch = t.mock.method(globalThis, "fetch", (_url, { signal }) =>
    new Promise((resolve, reject) => {
      finishRequest = resolve;
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    }),
  );
  t.after(() => finishRequest?.(Response.json(response)));

  const execution = webSearch({ apiKey: "test-api-key" }).execute(input, {
    ...options,
    abortSignal: controller.signal,
  });
  assert.equal(fetch.mock.callCount(), 1);
  controller.abort(new DOMException("Search cancelled", "AbortError"));

  assert.strictEqual(fetch.mock.calls[0].arguments[1].signal, controller.signal);
  await assert.rejects(execution, /Search cancelled/);
});

test("webSearch returns results when no abort signal is supplied", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(response));

  const result = await webSearch({ apiKey: "test-api-key" }).execute(input, options);

  assert.deepEqual(result, response);
  assert.equal(fetch.mock.callCount(), 1);
});

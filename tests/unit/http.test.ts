import { afterEach, describe, expect, it, vi } from "vitest";
import { createHttpClient } from "../../src/client/http.js";
import { createManagementClient } from "../../src/client/management.js";
import { loadConfig } from "../../src/config/env.js";

const config = () =>
  loadConfig({ YANDEX_METRICA_TOKEN: "test_token", YANDEX_METRICA_TIMEOUT_MS: "1000" });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("http client", () => {
  it("returns a long Retry-After to the caller instead of sleeping through it", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      async () => new Response("{}", { status: 429, headers: { "Retry-After": "3600" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(createHttpClient(config()).getJson("/x")).rejects.toMatchObject({
      status: 429,
      retryAfter: 3_600_000,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("times out when the body stalls after the headers", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => ({
      ok: true,
      text: () =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(Object.assign(new Error("aborted"), { name: "AbortError" })),
          );
        }),
    }));
    const result = expect(createHttpClient(config()).getJson("/x")).rejects.toThrow(
      "timed out after 1000ms",
    );
    await vi.advanceTimersByTimeAsync(1000);
    await result;
  });

  it("reports a deletion only when the API confirms it", async () => {
    const client = createManagementClient(config());
    vi.stubGlobal("fetch", async () => new Response('{"success":true}'));
    await expect(client.deleteCounter({ counter_id: 1 })).resolves.toBeUndefined();
    vi.stubGlobal("fetch", async () => new Response('{"success":false}'));
    await expect(client.deleteCounter({ counter_id: 1 })).rejects.toThrow("did not confirm");
  });
});

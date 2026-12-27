import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createManagementClient } from "../../src/client/management.js";
import { loadConfig } from "../../src/config/env.js";
import { fixtureCountersResponse } from "../fixtures/index.js";

const testConfig = () =>
  loadConfig({
    YANDEX_METRICA_TOKEN: "test_token",
    YANDEX_METRICA_BASE_URL: "https://api-metrika.yandex.net",
  });

describe("listCounters (mocked)", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => JSON.stringify(fixtureCountersResponse),
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls correct endpoint and returns counters", async () => {
    const client = createManagementClient(testConfig());
    const result = await client.listCounters({});
    expect(result.counters).toHaveLength(1);
    expect(result.counters[0]?.id).toBe(12345678);

    const fetchMock = vi.mocked(fetch);
    const url = fetchMock.mock.calls[0]?.[0] as string;
    expect(url).toContain("/management/v1/counters");
  });

  it("maps page and search to the parameters the API has", async () => {
    const client = createManagementClient(testConfig());
    await client.listCounters({ page: 3, per_page: 50, search: "shop" });
    await client.listCounters({ page: 2 });

    const fetchMock = vi.mocked(fetch);
    const url = fetchMock.mock.calls[0]?.[0] as string;
    expect(new URL(url).search).toBe("?offset=101&per_page=50&search_string=shop");
    const second = fetchMock.mock.calls[1]?.[0] as string;
    expect(new URL(second).search).toBe("?offset=1001");
  });

  it("sends Authorization header with OAuth token", async () => {
    const client = createManagementClient(testConfig());
    await client.listCounters({});

    const fetchMock = vi.mocked(fetch);
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = options.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("OAuth test_token");
  });
});

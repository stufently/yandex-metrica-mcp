import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../../src/config/env.js";
import { registerAllTools } from "../../src/server/registerTools.js";
import {
  FIXTURE_COUNTER_ID,
  FIXTURE_REQUEST_ID,
  fixtureComparisonResponse,
  fixtureCounterResponse,
  fixtureCountersResponse,
  fixtureEvaluationResponse,
  fixtureGoalsResponse,
  fixtureLogRequestResponse,
  fixtureLogRequestsResponse,
  fixtureReportResponse,
  fixtureTsvContent,
} from "../fixtures/index.js";

type Handler = (args: object) => Promise<{
  isError?: boolean;
  content: Array<{ type: string; text: string }>;
}>;

const counter = { counter_id: FIXTURE_COUNTER_ID };
const request = { ...counter, request_id: FIXTURE_REQUEST_ID };
const logs = {
  ...counter,
  date1: "2024-01-01",
  date2: "2024-01-07",
  source: "visits",
  fields: ["ym:s:visitID"],
};
const report = { counter_ids: [FIXTURE_COUNTER_ID], metrics: ["ym:s:visits"] };

/** [tool, arguments, API response]: the tool must return the response as it came. */
const cases: Array<[string, object, object]> = [
  ["yandex_metrica_list_counters", {}, fixtureCountersResponse],
  ["yandex_metrica_get_counter", counter, fixtureCounterResponse],
  ["yandex_metrica_list_goals", counter, fixtureGoalsResponse],
  ["yandex_metrica_create_counter", { name: "n", site: "example.com" }, fixtureCounterResponse],
  ["yandex_metrica_get_report", report, fixtureReportResponse],
  [
    "yandex_metrica_get_report",
    { ...report, date1_b: "2023-01-01", date2_b: "2023-01-07" },
    fixtureComparisonResponse,
  ],
  ["yandex_metrica_evaluate_logs_request", logs, fixtureEvaluationResponse],
  ["yandex_metrica_create_logs_request", logs, fixtureLogRequestResponse],
  ["yandex_metrica_list_logs_requests", counter, fixtureLogRequestsResponse],
  ["yandex_metrica_get_logs_request", request, fixtureLogRequestResponse],
  ["yandex_metrica_cancel_logs_request", request, fixtureLogRequestResponse],
  ["yandex_metrica_clean_logs_request", request, fixtureLogRequestResponse],
];

async function callTool(name: string, args: object, body: string): Promise<string> {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body)));
  const server = new McpServer({ name: "t", version: "0" });
  const spy = vi.spyOn(server, "registerTool");
  registerAllTools(server, loadConfig({ YANDEX_METRICA_TOKEN: "test_token" }));
  const handler = spy.mock.calls.find((call) => call[0] === name)?.[2] as unknown as Handler;
  const result = await handler(args);
  expect(result.isError).toBeFalsy();
  return result.content[0]?.text ?? "";
}

describe("tool responses are compact JSON with unchanged data", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(cases)("%s", async (name, args, body) => {
    const text = await callTool(name, args, JSON.stringify(body));
    expect(JSON.parse(text)).toEqual(body);
    expect(text).toBe(JSON.stringify(JSON.parse(text)));
  });

  it("yandex_metrica_download_logs_part keeps the TSV intact", async () => {
    const args = { ...request, part_number: 0, mode: "preview" };
    const text = await callTool("yandex_metrica_download_logs_part", args, fixtureTsvContent);
    expect(JSON.parse(text)).toEqual({
      mode: "preview",
      truncated: false,
      bytes_read: fixtureTsvContent.length,
      content: fixtureTsvContent,
    });
    expect(text).toBe(JSON.stringify(JSON.parse(text)));
  });
});

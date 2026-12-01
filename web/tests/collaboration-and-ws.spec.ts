import { describe, expect, it } from "vitest";
import {
  reasoningEffortOptionsFromSupportedLevels,
  supportedReasoningEffortValues,
} from "@/lib/reasoning-effort";
import { wsUrl } from "@/shared/api/client";

describe("reasoning-effort null safety", () => {
  it("handles null and undefined supported_reasoning_efforts without throwing", () => {
    expect(reasoningEffortOptionsFromSupportedLevels(null)).toEqual([]);
    expect(reasoningEffortOptionsFromSupportedLevels(undefined)).toEqual([]);
    expect(
      supportedReasoningEffortValues({
        provider: "openai",
        model: "gpt-4o",
        supported_reasoning_efforts: null,
      }),
    ).toEqual([]);
  });
});

describe("wsUrl", () => {
  it("keeps already-qualified ws/wss URLs unchanged", () => {
    expect(wsUrl("wss://example.com/ws")).toBe("wss://example.com/ws");
    expect(wsUrl("ws://localhost:8001/ws")).toBe("ws://localhost:8001/ws");
  });
});

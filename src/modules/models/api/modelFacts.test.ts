import { ApiClient } from "@/lib/api/client";
import {
  fetchModelDetails,
  listCloudCatalogue,
  listCloudModels,
  mergeCloudModels,
} from "@/modules/models/api/models";

type FetchMock = jest.Mock<Promise<Response>, [string, RequestInit?]>;

function respond(body: unknown): void {
  const mock = jest.fn() as FetchMock;
  mock.mockResolvedValueOnce(
    new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }),
  );
  (globalThis as { fetch: typeof fetch }).fetch = mock as unknown as typeof fetch;
}

const client = new ApiClient({ baseUrl: "https://example.com", getKeypair: () => null });

describe("model facts from the API", () => {
  it("drops a model that cannot complete from the catalogue, and keeps one that lists nothing", async () => {
    respond({
      models: [
        { name: "glm-5.3", capabilities: ["completion", "tools"] },
        { name: "clef:27b", capabilities: ["decision", "vision"] },
        { name: "no-capabilities" },
      ],
    });
    expect(await listCloudCatalogue(client)).toEqual(["glm-5.3", "no-capabilities"]);
  });

  it("reads the required plan and the context window off a recommendation", async () => {
    respond({
      recommendations: [
        { model: "glm-5.3-flash:cloud", required_plan: "pro", context_length: 1048576 },
        { model: "qwen3.5:4b", context_length: 0 },
      ],
    });
    expect(await listCloudModels(client)).toEqual([
      { name: "glm-5.3-flash:cloud", requiredPlan: "pro", contextLength: 1048576 },
      { name: "qwen3.5:4b" },
    ]);
  });

  it("carries the plan through the merge", () => {
    const merged = mergeCloudModels(
      [{ name: "glm-5.3-flash:cloud", requiredPlan: "pro", contextLength: 1048576 }],
      ["glm-5.3-flash", "glm-5.3"],
    );
    expect(merged[0]).toMatchObject({ isRecommended: true, requiredPlan: "pro", contextLength: 1048576 });
    expect(merged[1]).toEqual({ name: "glm-5.3" });
  });

  it("finds the context window under the architecture's own key", async () => {
    respond({
      capabilities: ["completion", "thinking"],
      model_info: { "general.architecture": "glm_dsa_moe", "glm_dsa_moe.context_length": 1048576 },
    });
    expect(await fetchModelDetails(client, "glm-5.3")).toEqual({
      capabilities: ["completion", "thinking"],
      contextLength: 1048576,
    });
  });

  it("says null when /api/show names no window", async () => {
    respond({ capabilities: ["completion"] });
    expect((await fetchModelDetails(client, "x")).contextLength).toBeNull();
  });
});

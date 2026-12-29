import type { ApiClient } from "@/lib/api/client";
import { webFetch, webSearch } from "@/modules/chat/api/webSearch";

describe("web tools", () => {
  it("hand the reply's signal to the request, so Stop ends it", async () => {
    const json = jest.fn().mockResolvedValue({});
    const client = { json } as unknown as ApiClient;
    const { signal } = new AbortController();

    await webSearch(client, "rust async", signal);
    await webFetch(client, "https://example.com", signal);

    expect(json).toHaveBeenNthCalledWith(
      1,
      "/api/web_search",
      expect.objectContaining({ signal }),
    );
    expect(json).toHaveBeenNthCalledWith(
      2,
      "/api/web_fetch",
      expect.objectContaining({ signal }),
    );
  });
});

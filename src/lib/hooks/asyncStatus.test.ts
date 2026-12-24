import { toAsyncStatus } from "@/lib/hooks/asyncStatus";

describe("toAsyncStatus", () => {
  it("is loading while the first read runs", () => {
    expect(toAsyncStatus({ isLoading: true, isError: false }, false)).toBe("loading");
  });
  it("is an error only when there is nothing to show", () => {
    expect(toAsyncStatus({ isLoading: false, isError: true }, false)).toBe("error");
    expect(toAsyncStatus({ isLoading: false, isError: true }, true)).toBe("ready");
  });
  it("is ready once the read lands, empty or not", () => {
    expect(toAsyncStatus({ isLoading: false, isError: false }, false)).toBe("ready");
    expect(toAsyncStatus({ isLoading: false, isError: false }, true)).toBe("ready");
  });
});

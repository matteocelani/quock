import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import React from "react";
import type { CloudModel } from "@/modules/models/api/models";
import { useCloudModels } from "@/modules/models/hooks/useCloudModels";
import { writeKnownCloudModels } from "@/modules/models/lib/knownCloudModels";

const mockFetchList = jest.fn<Promise<CloudModel[]>, []>();
jest.mock("@/modules/models/lib/cloudModelList", () => ({
  fetchCloudModelList: (): Promise<CloudModel[]> => mockFetchList(),
}));
jest.mock("@/lib/contexts/ApiContext", () => ({ useApi: (): object => ({ client: {} }) }));
jest.mock("@/modules/auth/hooks/useAuth", () => ({ useAuth: (): object => ({ isAuthenticated: true }) }));

it("starts from the stored list and still asks the server at once", async () => {
  writeKnownCloudModels([{ name: "glm-5.2" }]);
  mockFetchList.mockResolvedValue([{ name: "glm-5.3" }]);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
    React.createElement(QueryClientProvider, { client }, children);
  const { result, unmount } = renderHook(() => useCloudModels(), { wrapper });
  expect(result.current.data).toEqual([{ name: "glm-5.2" }]);
  await waitFor(() => expect(result.current.data).toEqual([{ name: "glm-5.3" }]));
  unmount();
  client.clear();
});

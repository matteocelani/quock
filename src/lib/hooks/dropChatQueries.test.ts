import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { dropChatQueries } from "@/lib/hooks/dropChatQueries";
import { queryKeys } from "@/lib/hooks/queryKeys";
import { asChatId } from "@/lib/types/ids";

const CHAT_KEY = queryKeys.chat(asChatId("c1"));

describe("dropChatQueries", () => {
  it("removes what nobody shows and reads again what is on screen", async () => {
    const client = new QueryClient();
    let rows = ["old"];
    client.setQueryData(CHAT_KEY, "old");
    const sidebar = new QueryObserver<string[]>(client, { queryKey: queryKeys.chats(), queryFn: () => Promise.resolve(rows) });
    const stop = sidebar.subscribe(() => undefined);
    await sidebar.refetch();
    rows = [];
    dropChatQueries(client);
    expect(client.getQueryData(CHAT_KEY)).toBeUndefined();
    expect(sidebar.getCurrentResult().data).toBeUndefined();
    await new Promise((resolve) => setImmediate(resolve));
    expect(sidebar.getCurrentResult().data).toEqual([]);
    stop();
    client.clear();
  });
});

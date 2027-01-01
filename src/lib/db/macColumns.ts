// The Mac's columns: how hard a chat's model thinks (NULL leaves it to the model), web search for models on this Mac
// (off until asked, since it sends words to the web), and what a failed or shortened reply has to say beyond its code.
export const ADD_MAC_COLUMNS = `
  ALTER TABLE chats ADD COLUMN think_level TEXT;
  ALTER TABLE chats ADD COLUMN web_search_local INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE message_extras ADD COLUMN run_detail TEXT;
`;

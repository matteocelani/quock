// The composer choices of one chat that only the Mac offers. Apart from ChatRepository, whose rows every platform reads.

import type { SQLiteDatabase } from "expo-sqlite";
import type { ChatId } from "@/lib/types/ids";

// `true` and `false` are on and off; a word is one of the model's own levels.
export type ThinkLevel = boolean | string;

export interface ChatModes {
  // Null leaves it to the model.
  thinkLevel: ThinkLevel | null;
  // Web search while the chat's model runs on this Mac; a cloud model keeps its own switch.
  isLocalSearchOn: boolean;
}

interface ModesRow {
  think_level: string | null;
  web_search_local: number;
}

function parseLevel(raw: string | null): ThinkLevel | null {
  if (raw === "true") return true;
  return raw === "false" ? false : raw;
}

export class ChatModesRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async get(id: ChatId): Promise<ChatModes> {
    const row = await this.db.getFirstAsync<ModesRow>(
      "SELECT think_level, web_search_local FROM chats WHERE id = ?",
      [id],
    );
    return { thinkLevel: parseLevel(row?.think_level ?? null), isLocalSearchOn: row?.web_search_local === 1 };
  }

  async setThinkLevel(id: ChatId, level: ThinkLevel | null): Promise<void> {
    await this.db.runAsync("UPDATE chats SET think_level = ? WHERE id = ?", [level === null ? null : String(level), id]);
  }

  async setLocalSearch(id: ChatId, isOn: boolean): Promise<void> {
    await this.db.runAsync("UPDATE chats SET web_search_local = ? WHERE id = ?", [isOn ? 1 : 0, id]);
  }
}

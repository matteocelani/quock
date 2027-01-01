// How long the lines about one change have to turn up before VoiceOver says one of them. Longer than a failed reply takes
// to be announced (REPLY_EXTRAS_SETTLE_MS), which comes first.
export const LINES_SETTLE_MS = 600;
// For this long after a failed reply, a line with the same reason is about the same thing. A check of Ollama that hangs
// takes two seconds to say so.
export const REPLY_TELLS_MS = 3000;

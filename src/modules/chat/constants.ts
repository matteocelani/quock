// Chat module constants — values used only within the chat feature (list, composer, streaming, attachments).

export const WIDE_ORDERED_MARKER_FROM = 10;

// Clock unit for the chat's day stamps.
export const MS_PER_DAY = 86_400_000;

// Message list: bottom inset clears the absolute composer.
export const DEFAULT_BOTTOM_INSET = 96;
export const LIST_DRAW_DISTANCE = 400;
// Streaming auto-follow: re-engage is decided once per gesture at its end. Within CLAMP px of the end the offset is clamped and can't lie, so engagement is unconditional; otherwise the gesture must have a net downward displacement (beyond the dead zone) and finish within the REENGAGE band, sized generously because the bottom keeps running away during a fling over a fast stream.
export const AT_BOTTOM_CLAMP_PX = 16;
export const AT_BOTTOM_REENGAGE_PX = 200;
export const DRAG_NET_DEAD_ZONE_PX = 8;
// After a reply lands its text is redrawn and its sources come in: how long a reader at the end is kept there meanwhile.
export const LANDING_SETTLE_MS = 1000;
// A chat opening at its end stays unseen until its texts are measured and its height has been still for two frames.
export const OPENING_QUIET_MS = 32;
// Only a safety net for a text that never reports: a long reply takes over 80 ms, mostly behind the closing drawer.
export const OPENING_MAX_MS = 300;

// Streaming cursor blink: fades to MIN_OPACITY at the trough for a soft pulse, not a hard on/off.
export const STREAMING_CURSOR_DURATION_MS = 540;
export const STREAMING_CURSOR_MIN_OPACITY = 0.25;

// EmptyState fade-in; longer than the standard 180ms so it reads as a hero, not a flash.
export const EMPTY_STATE_FADE_MS = 260;

// Attachments: chip entrance slide + pick-time size cap (20 MB matches the lowest cap among Claude/ChatGPT/Gemini).
export const ATTACHMENT_CHIP_SLIDE_DISTANCE = 14;
export const ATTACHMENT_MAX_BYTES = 20_000_000;
// Per-message total across all attachments: a pile of in-budget files still overflows the request (the cloud stalls on it, the device strains to hold it) even when no single file trips the per-file cap.
export const ATTACHMENT_MAX_TOTAL_BYTES = 20_000_000;
export const BYTES_PER_MB = 1_000_000;
// Photos pickable in one library trip — a handful is plenty, capped so reading many large images into memory at once can't OOM the picker.
export const ATTACHMENT_SELECTION_LIMIT = 8;
// Downscale captured/picked photos before upload: full-resolution images stall the cloud vision model regardless of byte size. 2048px long edge + JPEG recompress keeps detail while staying within model limits.
export const IMAGE_MAX_UPLOAD_DIMENSION = 2048;
export const IMAGE_UPLOAD_COMPRESS = 0.8;
// Text documents (txt/md/csv/json/code) are folded into the message as plain text — cap per-file and
// per-turn characters so a large file can't blow the model context or stall the request.
export const DOCUMENT_TEXT_MAX_CHARS = 100_000;
export const DOCUMENT_TEXT_TOTAL_MAX_CHARS = 200_000;
// Binary sniff: a decoded doc with more than this ratio of U+FFFD chars in its first N chars is rejected as binary.
export const DOCUMENT_BINARY_SNIFF_CHARS = 1000;
export const DOCUMENT_BINARY_REPLACEMENT_RATIO = 0.1;
// Average characters per page below which a PDF's pages ARE pictures (a scan) and the vision half earns its cost; a
// digital document averages thousands and renders nothing. No page-count cap on either half — bytes are the ceiling.
export const PDF_TEXT_THIN_CHARS_PER_PAGE = 100;
// Ceiling on the images REPLAYED across a whole conversation, kept apart from the per-message cap above: every turn
// re-uploads them (the cloud is stateless), so without its own bound one fat turn would tax every turn after it.
export const ATTACHMENT_REPLAY_MAX_BYTES = 20_000_000;
// 2048 / 842pt (A4's long edge): the render lands ON the upload ceiling instead of 57px past it, so the resize pass —
// which decodes and redraws the whole page just to shave those pixels — never runs for A4 or Letter.
export const PDF_PAGE_RENDER_SCALE = 2.43;
// Filenames a failure toast spells out before falling back to "and N more": its body is clamped to two lines, and a
// third name pushes the count past what fits.
export const TOAST_MAX_NAMED_FILES = 2;
// The type a folder comes with, from the Finder.
export const FOLDER_MIME = "inode/directory";
// Pages of a SCAN that get rendered and read. A scan costs a render plus a recognition per page — around a second each
// — so this bounds the wait, not the payload; a document that reads as text has no cap at all.
export const PDF_OCR_MAX_PAGES = 30;

// Steady painting speed for a streaming answer, and how far behind the model the screen may fall while spending a
// burst. Faster than comfortable reading on purpose: the pacing is there to remove stutter, not to slow the answer.
export const STREAM_REVEAL_CHARS_PER_SEC = 280;
export const STREAM_REVEAL_MAX_LAG_MS = 350;
// How long a live stream must produce nothing before the UI says so. Short enough to cover a pause the eye notices,
// long enough that the gaps between ordinary tokens never trip it.
export const STREAM_SILENCE_MS = 600;

// Composer: visible-rows cap before the TextField starts scrolling internally. Line height lives in componentLayout.composer.inputLineHeight — one home.
export const COMPOSER_MAX_LINES = 8;
// At accessibility sizes fewer rows, so the strip and the + panel above the card still fit under the header.
export const COMPOSER_MAX_LINES_LARGE = 3;
// How long the keyboard takes to finish moving the composer card.
export const COMPOSER_KEYBOARD_SETTLE_MS = 400;

// Web search: results per query (Ollama default 5, max 10).
export const WEB_SEARCH_MAX_RESULTS = 5;
// One ceiling for every agentic tool round (web and memory share the loop); one over the old web-only 4 so a memory call
// never costs web search a round.
export const TOOL_MAX_ROUNDS = 5;

// Streaming + cache throttles: coalesce React patches to ~60Hz and disk writes to 200ms.
export const REACT_FLUSH_MS = 16;
export const DB_FLUSH_MS = 200;
export const CHATS_STALE_TIME_MS = 30 * 1000;

// User message bubble entrance: translateY start, fade window, and freshness window during which the spring fires.
export const USER_MESSAGE_ENTER_TRANSLATE_Y = 8;
export const USER_MESSAGE_ENTER_FADE_MS = 200;
export const USER_MESSAGE_FRESH_WINDOW_MS = 1500;
// The dev preview waits for the thread to settle before it opens the message menu.
export const USER_MESSAGE_MENU_PREVIEW_OPEN_DELAY_MS = 600;

// The frame's folded bubble shows eleven lines above Show more.
export const USER_MESSAGE_COLLAPSED_LINES = 11;
// Shorter than this (and on fewer lines) a sent message can't pass eleven lines even at the largest text size, so it is never measured.
export const USER_MESSAGE_FOLD_MIN_CHARS = 64;

// First-message preview used to auto-title a brand-new chat in the sidebar list.
export const CHAT_AUTO_TITLE_MAX_CHARS = 60;
// A generated title longer than this is cut at a word boundary; the prompt asks for three to six words.
export const CHAT_GENERATED_TITLE_MAX_CHARS = 48;
// How much of the first message and of the first reply the title request carries: enough for the topic, no more.
export const CHAT_TITLE_SOURCE_MAX_CHARS = 1000;

// Excerpt spotlight rim: one lap of the edge light. Slow enough to read as drift, and long enough that a menu open for
// two or three seconds never shows the light repeat.
export const EXCERPT_GLOW_LAP_MS = 3200;

// Longest gap between two chunks of one streamed answer before the connection is treated as dead. Deliberately under
// the 60s URLSession applies on iOS: whichever fires first owns the error, and the platform's arrives unclassifiable.
export const STREAM_READ_DEADLINE_MS = 45_000;
// A model on the Mac still loading after this is a large one, and the line says so.
export const OLLAMA_SLOW_LOAD_MS = 15_000;

// Successful remember_fact calls per reply; forget is not counted so "forget everything about me" works in one go.
export const MEMORY_MAX_SAVES_PER_TURN = 2;
// Reply cap for a model running on the phone: long enough for a full answer, short enough that a runaway generation
// cannot hold the GPU (and the battery) for minutes.
export const ON_DEVICE_MAX_TOKENS = 2048;
// What a continuation cannot lose: the question, its half answer, and the ask to go on.
export const CONTINUATION_TURNS = 3;
// The same on a model that goes on from its own words, with no ask.
export const RESUMED_TURNS = 2;

// The Sources sheet opens at the medium detent.
export const SOURCES_SHEET_SNAP = "49.4%" as const;
// The large detent the grabber pulls it up to: the model sheet's height, the tallest a sheet stands here.
export const SOURCES_SHEET_SNAP_LARGE = "86.5%" as const;
// How long a Copy chip reads as a check before settling back.
export const COPIED_CONFIRM_MS = 1500;
// Drawer search: wait for a pause in typing before scanning message text, and cap how many chats one scan returns.
export const SEARCH_DEBOUNCE_MS = 200;
export const MESSAGE_SEARCH_LIMIT = 50;
// How long the soft highlight on an opened search hit stays before it fades.
export const SEARCH_HIT_HIGHLIGHT_HOLD_MS = 1600;
// Retries for a chat read that failed for a reason other than the row being gone (TanStack's own default).
export const CHAT_LOAD_RETRY_COUNT = 3;
// Letting the thread go in a downward flick faster than this (pt per ms) puts the keyboard away; a slower drag only scrolls.
export const KEYBOARD_FLICK_VELOCITY = 0.2;
// A pull down on the message text has to start within this; held longer, the touch is the text's (Android's long press
// takes 400 ms, iOS's 500).
export const COMPOSER_PULL_MAX_HOLD_MS = 350;
// A touch on the message text this soon after the last one may be a double tap, whose drag selects by the word.
export const COMPOSER_PULL_DOUBLE_TAP_MS = 350;
// Settings is drawn ahead of its tap this long after the chat comes up, once its own animations are over.
export const SETTINGS_PRELOAD_DELAY_MS = 1500;
// How often it asks again while a local model is in memory or the keyboard is up.
export const SETTINGS_PRELOAD_RETRY_MS = 5000;
// How long the chat has been still before the files old chats left behind are cleared, once per build.
export const FILE_SWEEP_DELAY_MS = 5000;
// Leftover files deleted in one go before the app gets a turn.
export const FILES_PER_TURN = 50;
// Folder, in the app's cache, of the sent photos written out again after their own file was lost.
export const RESTORED_PHOTOS_DIR = "restored-photos";
// Folder, in the Mac app's cache, of the one photo last handed to the save panel, under the name it was sent with.
export const PHOTO_EXPORT_DIR = "photo-export";
// Every folder of the cache an attachment's file can be in: the pickers', the resizer's and the two above.
export const ATTACHMENT_FILE_DIRS: readonly string[] = ["ImagePicker", "DocumentPicker", "ImageManipulator", RESTORED_PHOTOS_DIR, PHOTO_EXPORT_DIR];
// A thread opened at a search hit is aimed again for at most this many frames, or until it has stood still for the second.
export const HIT_SETTLE_FRAMES = 40;
export const HIT_SETTLED_FRAMES = 6;

// What a reply leaves beside its text (sources, the reasons of a failure) is read again within this of its end.
export const REPLY_EXTRAS_SETTLE_MS = 300;

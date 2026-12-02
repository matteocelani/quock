// Auth module constants — first-run choreography + Ed25519 / SSH wire-format values.

// Consent's "Opening sign-in…" is held at least this long so it never flickers.
export const LOGIN_MIN_LOADING_MS = 1500;

// Welcome: the headline rises 80ms after the tile and the button 80ms after that, each 8pt over a 320ms fade; the bear starts at 0.85.
export const LOGIN_STAGGER_TITLE_DELAY_MS = 80;
export const LOGIN_STAGGER_BUTTON_DELAY_MS = 160;
export const LOGIN_ELEMENT_FADE_MS = 320;
export const LOGIN_ELEMENT_TRANSLATE_Y = 8;
export const LOGIN_LOGO_SCALE_FROM = 0.85;

// Poll cadence for /api/me while the connect-URL browser is open. Tuned to beat Ollama's server-bind → JS `ollama://` redirect, which fires within a few hundred ms of the user tapping Connect; a sub-second cadence is what lets `WebBrowser.dismissAuthSession()` land before iOS surfaces "Safari cannot open the page" on phones without the first-party Ollama app.
export const BIND_POLL_INTERVAL_MS = 500;

// SecureStore slot for the persisted Ed25519 seed (32 raw bytes, base64). The full secret is re-derived on reload.
export const KEYPAIR_SEED_STORE_KEY = "ollama_ed25519_seed";
// Ed25519 raw byte lengths defined by the curve / RFC 8032.
export const ED25519_SEED_BYTES = 32;
export const ED25519_PUBLIC_KEY_BYTES = 32;
export const ED25519_SECRET_KEY_BYTES = 64;
// SSH wire-format markers for ed25519 keys, per RFC 4253 §6.6 + draft-bjh21-ssh-ed25519.
export const SSH_ED25519_TYPE = "ssh-ed25519";
// Length-prefix bytes in the SSH wire format are 32-bit big-endian.
export const SSH_LENGTH_PREFIX_BYTES = 4;

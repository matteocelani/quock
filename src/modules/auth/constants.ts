// Auth module constants: first-run choreography and the sign-in poll.

// Consent's "Opening sign-in…" is held at least this long so it never flickers.
export const LOGIN_MIN_LOADING_MS = 1500;

// Welcome's stagger: the tile lands first, then the headline, then the button, so the eye follows the reading order.
export const LOGIN_STAGGER_TITLE_DELAY_MS = 80;
export const LOGIN_STAGGER_BUTTON_DELAY_MS = 160;
export const LOGIN_ELEMENT_FADE_MS = 320;
export const LOGIN_ELEMENT_TRANSLATE_Y = 8;
export const LOGIN_LOGO_SCALE_FROM = 0.85;

// Poll cadence for /api/me while the connect-URL browser is open. Tuned to beat Ollama's server-bind → JS `ollama://` redirect, which fires within a few hundred ms of the user tapping Connect; a sub-second cadence is what lets `WebBrowser.dismissAuthSession()` land before iOS surfaces "Safari cannot open the page" on phones without the first-party Ollama app.
export const BIND_POLL_INTERVAL_MS = 500;

// The Mac signs in to Ollama in the browser, which cannot be closed from here, so nothing is gained by asking faster.
export const OLLAMA_SIGN_IN_POLL_MS = 2000;

// The device is signed out by then, so the server gets this long to hear it and no more.
export const SIGN_OUT_TIMEOUT_MS = 3000;

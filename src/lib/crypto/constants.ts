// Ed25519 and SSH wire-format values for the device keypair.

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

export async function signPayload(
  payload: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const data = encoder.encode(payload);

  const key = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await crypto.subtle.sign("HMAC", key, data);

  // Convert ArrayBuffer to hex string
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifySignature(
  payload: string,
  signature: string,
  secret: string,
): Promise<boolean> {
  const expectedSignature = await signPayload(payload, secret);
  return constantTimeEqual(signature, expectedSignature);
}

/**
 * Compare two strings without leaking where they differ through timing.
 * Runs over the longer of the two inputs so a length mismatch is also folded
 * into the final result instead of returning early.
 *
 * Web Crypto does not expose a portable constant-time comparison, so we do it
 * manually to keep this working on Node, Edge and browser runtimes.
 */
function constantTimeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let mismatch = a.length ^ b.length;

  for (let index = 0; index < length; index++) {
    mismatch |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  }

  return mismatch === 0;
}

export { constantTimeEqual };

const ENCRYPTION_VERSION = "v2";
/** Values saved before `v2` all used this salt. */
const LEGACY_SALT = "convoform-salt";

/** Encrypts a value as `v2:salt:iv:ciphertext`, with a new salt every time. */
export async function encrypt(text: string, key: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await deriveEncryptionKey(key, salt),
    new TextEncoder().encode(text),
  );

  return [
    ENCRYPTION_VERSION,
    bytesToHex(salt),
    bytesToHex(iv),
    bytesToHex(new Uint8Array(encrypted)),
  ].join(":");
}

/** Decrypts a value from `encrypt`, also in the older `iv:ciphertext` format. */
export async function decrypt(
  encryptedText: string,
  key: string,
): Promise<string> {
  const parts = encryptedText.split(":");
  const isVersioned = parts[0] === ENCRYPTION_VERSION;
  const [saltHex, ivHex, encryptedHex] = isVersioned
    ? parts.slice(1)
    : [undefined, ...parts];
  if (!ivHex || !encryptedHex || (isVersioned && !saltHex)) {
    throw new Error("Invalid encrypted text format");
  }

  const salt = saltHex
    ? hexToBytes(saltHex)
    : new Uint8Array(new TextEncoder().encode(LEGACY_SALT));
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: hexToBytes(ivHex) },
    await deriveEncryptionKey(key, salt),
    hexToBytes(encryptedHex),
  );

  return new TextDecoder().decode(decrypted);
}

async function deriveEncryptionKey(
  key: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );

  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    hex.match(/.{1,2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [],
  );
}

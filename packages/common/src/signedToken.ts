import { signPayload, verifySignature } from "./crypto";

/**
 * Creates `version.payload.signature`. The version is part of the signed text,
 * so a token made for one purpose is never valid for another.
 */
export async function createSignedToken(
  version: string,
  payload: object,
  secret: string,
): Promise<string> {
  const signedContent = `${version}.${encodePayload(payload)}`;
  return `${signedContent}.${await signPayload(signedContent, secret)}`;
}

/**
 * Returns the payload of a token with a valid signature, otherwise `null`. The
 * caller still has to check its shape and expiry.
 */
export async function readSignedToken(
  expectedVersion: string,
  token: string,
  secret: string,
): Promise<unknown> {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return null;
  }

  const [version, encodedPayload, signature] = parts;
  if (version !== expectedVersion || !encodedPayload || !signature) {
    return null;
  }

  try {
    const isValid = await verifySignature(
      `${version}.${encodedPayload}`,
      signature,
      secret,
    );
    return isValid ? decodePayload(encodedPayload) : null;
  } catch {
    return null;
  }
}

function encodePayload(payload: object): string {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function decodePayload(encodedPayload: string): unknown {
  const normalized = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }

  return JSON.parse(new TextDecoder().decode(bytes));
}

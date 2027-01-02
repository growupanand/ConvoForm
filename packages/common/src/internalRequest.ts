import { constantTimeEqual, signPayload } from "./crypto";

/** Header of a signed request between ConvoForm's own servers. */
export const INTERNAL_SIGNATURE_HEADER = "X-ConvoForm-Signature";

/** Allows for a slow request and for clocks that differ a little. */
const MAX_AGE_SECONDS = 5 * 60;

export type SecretPurpose =
  | "internal-request"
  | "channel-control"
  | "realtime-broadcast"
  | "realtime-token"
  | "conversation-token";

/**
 * Makes a separate secret for one job from the secret the servers share. One
 * job's secret can't be used for another, and doesn't reveal the shared one.
 */
export function deriveSecret(
  sharedSecret: string,
  purpose: SecretPurpose,
): Promise<string> {
  if (!sharedSecret) {
    throw new Error("The shared secret is empty");
  }
  return signPayload(`convoform:${purpose}`, sharedSecret);
}

type InternalRequest = {
  method: string;
  url: string;
  body: string;
};

/** Signs the method, path, time and body of a request to our own server. */
export async function signInternalRequest(
  request: InternalRequest,
  sharedSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<string> {
  const signature = await signPayload(
    getSignedText(request, nowSeconds),
    await deriveSecret(sharedSecret, "internal-request"),
  );
  return `t=${nowSeconds},v1=${signature}`;
}

/** False when the signature is wrong, too old or made for another request. */
export async function verifyInternalRequestSignature(
  request: InternalRequest,
  header: string,
  sharedSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const match = header.match(/^t=(\d{1,12}),v1=([0-9a-f]{64})$/);
  const [, timestamp, signature] = match ?? [];
  if (!timestamp || !signature || !sharedSecret) {
    return false;
  }

  if (Math.abs(nowSeconds - Number(timestamp)) > MAX_AGE_SECONDS) {
    return false;
  }

  const expected = await signPayload(
    getSignedText(request, Number(timestamp)),
    await deriveSecret(sharedSecret, "internal-request"),
  );
  return constantTimeEqual(signature, expected);
}

/** The host is left out: the same server can have an internal and a public one. */
function getSignedText({ method, url, body }: InternalRequest, time: number) {
  return [time, method.toUpperCase(), new URL(url).pathname, body].join("\n");
}

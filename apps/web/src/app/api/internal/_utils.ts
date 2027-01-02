import { env } from "@convoform/api/src/env";
import {
  INTERNAL_SIGNATURE_HEADER,
  verifyInternalRequestSignature,
} from "@convoform/common";
import { type NextRequest, NextResponse } from "next/server";

export type InternalRequestVerification =
  | { ok: true; rawBody: string }
  | { ok: false; response: NextResponse };

/**
 * Verify `X-ConvoForm-Signature`, a recent signature of the method, path and
 * raw body, using the same shared secret as the existing internal tRPC procedures.
 */
export async function verifyInternalRequest(
  request: NextRequest,
): Promise<InternalRequestVerification> {
  const rawBody = await request.text();
  const signature = request.headers.get(INTERNAL_SIGNATURE_HEADER);

  if (!signature) {
    return unauthorized("Missing internal request signature");
  }

  let isValid = false;
  try {
    isValid = await verifyInternalRequestSignature(
      { method: request.method, url: request.url, body: rawBody },
      signature,
      env.INTERNAL_EMAIL_API_SECRET,
    );
  } catch (error) {
    console.error("Failed to verify internal request signature", error);
  }

  if (!isValid) {
    return unauthorized("Invalid internal request signature");
  }

  return { ok: true, rawBody };
}

function unauthorized(message: string): InternalRequestVerification {
  return {
    ok: false,
    response: NextResponse.json({ error: message }, { status: 401 }),
  };
}

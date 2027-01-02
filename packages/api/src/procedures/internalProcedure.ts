import {
  INTERNAL_SIGNATURE_HEADER,
  verifyInternalRequestSignature,
} from "@convoform/common";
import { TRPCError } from "@trpc/server";
import { env } from "../env";
import { publicProcedure } from "./publicProcedure";

/**
 * Internal (server-to-server) procedure
 *
 * Requires a valid `X-ConvoForm-Signature` header, a recent signature of the
 * method, path and raw body. Use this for procedures that must only be called by our
 * own server and must never be reachable from a browser.
 */
export const internalProcedure = publicProcedure.use(async ({ ctx, next }) => {
  const signature = ctx.headers?.get(INTERNAL_SIGNATURE_HEADER);

  if (!signature) {
    throw unauthorized("Missing internal request signature");
  }

  if (!ctx.rawBody || !ctx.req) {
    throw unauthorized("Raw request body is unavailable");
  }

  let isValid = false;
  try {
    isValid = await verifyInternalRequestSignature(
      { method: ctx.req.method, url: ctx.req.url, body: ctx.rawBody },
      signature,
      env.INTERNAL_EMAIL_API_SECRET,
    );
  } catch (error) {
    console.error("Failed to verify internal request signature", error);
  }

  if (!isValid) {
    throw unauthorized("Invalid internal request signature");
  }

  return next();
});

function unauthorized(message: string) {
  return new TRPCError({
    code: "UNAUTHORIZED",
    message,
  });
}

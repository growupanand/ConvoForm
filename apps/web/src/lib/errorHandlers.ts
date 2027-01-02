import {
  describeErrorForLog,
  getPublicErrorMessage,
} from "@convoform/api/src/lib/publicError";
import { NextResponse } from "next/server";
import { z } from "zod/v4";

export const sendErrorResponse = (error: any) => {
  if (error instanceof z.ZodError) {
    return NextResponse.json(z.treeifyError(error), { status: 400 });
  }

  if (error.name === "Unauthorized") {
    return NextResponse.json(
      { nonFieldError: error.message || "You are not authorized." },
      { status: 400 },
    );
  }

  if (error.name === "TOO_MANY_REQUESTS") {
    return NextResponse.json(
      {
        nonFieldError: error.message || "Rate limit exceeded",
        ...error.cause,
      },
      {
        status: 429,
      },
    );
  }

  const status = error.cause?.statusCode || error.statusCode || 500;
  if (status >= 500) {
    console.error("API request failed:", describeErrorForLog(error));
  }

  return NextResponse.json(
    {
      nonFieldError: getPublicErrorMessage(error),
      ...(error.cause?.errorCode && { errorCode: error.cause?.errorCode }),
    },
    { status },
  );
};

export const sendErrorMessage = (message: string, status: number) => {
  return NextResponse.json({ nonFieldError: message }, { status });
};

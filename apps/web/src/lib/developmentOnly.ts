import { notFound } from "next/navigation";

/**
 * Answers 404 outside local development. The playground has no sign-in or rate
 * limit, and its routes call ConvoForm's shared AI key.
 */
export function assertDevelopmentOnly(): void {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }
}

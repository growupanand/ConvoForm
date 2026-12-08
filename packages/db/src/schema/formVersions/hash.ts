import { createHash } from "node:crypto";

import type { FormVersionSnapshot } from "./snapshot";

/**
 * Recursively sort object keys and normalize Dates so the same content always
 * serializes to the same string, regardless of property insertion order.
 */
export function canonicalizeForHash(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map(canonicalizeForHash);
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};

    for (const key of Object.keys(record).sort()) {
      const child = record[key];
      if (child !== undefined) {
        normalized[key] = canonicalizeForHash(child);
      }
    }

    return normalized;
  }

  return value;
}

export function stableStringify(value: unknown): string {
  return JSON.stringify(canonicalizeForHash(value));
}

export function hashFormVersionSnapshot(snapshot: FormVersionSnapshot): string {
  // Field timestamps are bookkeeping, not content. Leave them out of the hash
  // so a timezone change or a metadata touch cannot mark a draft dirty.
  const content = {
    form: snapshot.form,
    formFields: snapshot.formFields.map(
      ({ createdAt: _createdAt, updatedAt: _updatedAt, ...field }) => field,
    ),
  };

  return createHash("sha256").update(stableStringify(content)).digest("hex");
}

/**
 * Stable id for a multiple-choice option. `crypto.randomUUID` is available in
 * secure browser contexts; the fallback keeps older/insecure previews usable.
 */
export function createOptionId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  return `opt_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

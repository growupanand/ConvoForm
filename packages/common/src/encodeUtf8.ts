export function encodeUtf8(value: string): Uint8Array<ArrayBuffer> {
  // Worker libs type TextEncoder#encode as Uint8Array<ArrayBufferLike>, while
  // DOM libs require an ArrayBuffer-backed view for BufferSource.
  return new TextEncoder().encode(value) as Uint8Array<ArrayBuffer>;
}

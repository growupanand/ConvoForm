import type { FetchImplementation } from "./guardedFetch";

// Only what is used here. This package is also compiled for the browser and for
// Cloudflare Workers, which have no Node types.
type IncomingResponse = {
  statusCode?: number;
  statusMessage?: string;
  headers: Record<string, string | string[] | undefined>;
  resume: () => void;
};
type NodeHttps = {
  request: (
    url: URL,
    options: Record<string, unknown>,
    onResponse: (incoming: IncomingResponse) => void,
  ) => {
    on: (event: "error", listener: (error: Error) => void) => void;
    end: (body?: Uint8Array) => void;
  };
};
type NodeStream = {
  Readable: { toWeb: (stream: IncomingResponse) => ReadableStream };
};

/**
 * Creates a `fetch` that connects only to the given addresses. DNS is not asked
 * again, so a hostname can't resolve to something else after it was checked.
 * TLS still verifies the certificate against the hostname.
 *
 * Returns null on runtimes without `node:https`, such as Cloudflare Workers.
 */
export function createPinnedFetch(
  addresses: string[],
): FetchImplementation | null {
  const https = getNodeModule<NodeHttps>("node:https");
  const stream = getNodeModule<NodeStream>("node:stream");
  if (!https?.request || !stream?.Readable) {
    return null;
  }

  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const body = request.body
      ? new Uint8Array(await request.arrayBuffer())
      : null;
    request.signal.throwIfAborted();

    return new Promise<Response>((resolve, reject) => {
      const outgoing = https.request(
        url,
        {
          method: request.method,
          headers: {
            ...Object.fromEntries(request.headers),
            // Unlike fetch, node:https does not decompress a response.
            "accept-encoding": "identity",
            ...(body ? { "content-length": String(body.byteLength) } : {}),
          },
          signal: request.signal,
          // No shared agent: a kept-alive socket could belong to an address
          // that was checked for another request.
          agent: false,
          lookup: createPinnedLookup(addresses),
        },
        (incoming) => {
          const status = incoming.statusCode ?? 502;
          const headers = new Headers();
          for (const [name, value] of Object.entries(incoming.headers)) {
            for (const item of Array.isArray(value) ? value : [value]) {
              if (item !== undefined) headers.append(name, item);
            }
          }

          const hasBody = ![101, 204, 205, 304].includes(status);
          if (!hasBody) incoming.resume();
          resolve(
            new Response(hasBody ? stream.Readable.toWeb(incoming) : null, {
              status,
              statusText: incoming.statusMessage,
              headers,
            }),
          );
        },
      );

      outgoing.on("error", (error) => {
        // Keep the abort reason, so callers can still tell a timeout apart.
        reject(request.signal.aborted ? request.signal.reason : error);
      });
      outgoing.end(body ?? undefined);
    });
  };
}

/** Answers the DNS question of a socket from a fixed list. */
export function createPinnedLookup(addresses: string[]) {
  const records = addresses.map((address) => ({
    address,
    family: address.includes(":") ? 6 : 4,
  }));

  return (
    _hostname: string,
    options: { all?: boolean },
    callback: (
      error: Error | null,
      address: string | { address: string; family: number }[],
      family?: number,
    ) => void,
  ) => {
    const [first] = records;
    if (!first) {
      callback(new Error("No checked address"), "");
    } else if (options.all) {
      callback(null, records);
    } else {
      callback(null, first.address, first.family);
    }
  };
}

function getNodeModule<T>(id: string): T | null {
  if (typeof process === "undefined") {
    return null;
  }

  const { getBuiltinModule } = process as unknown as {
    getBuiltinModule?: (id: string) => unknown;
  };
  try {
    return (getBuiltinModule?.(id) as T | undefined) ?? null;
  } catch {
    return null;
  }
}

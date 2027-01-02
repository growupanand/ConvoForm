import { describe, expect, it, mock } from "bun:test";
import { type AddressInfo, createServer } from "node:net";
import { createPinnedFetch, createPinnedLookup } from "./pinnedFetch";

describe("createPinnedFetch", () => {
  it("connects to the checked address and never asks DNS", async () => {
    const onConnection = mock((socket: { destroy: () => void }) =>
      socket.destroy(),
    );
    const server = createServer(onConnection);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const { port } = server.address() as AddressInfo;

    try {
      // The name can't resolve, so a connection proves the address was used.
      await expect(
        createPinnedFetch(["127.0.0.1"])?.(`https://name.invalid:${port}/`),
      ).rejects.toThrow();
      expect(onConnection).toHaveBeenCalledTimes(1);
    } finally {
      server.close();
    }
  });

  it("does not connect once the request is aborted", async () => {
    await expect(
      createPinnedFetch(["127.0.0.1"])?.("https://name.invalid/", {
        signal: AbortSignal.abort(new Error("stopped")),
      }),
    ).rejects.toThrow("stopped");
  });
});

describe("createPinnedLookup", () => {
  it("returns only the given addresses", () => {
    const callback = mock();

    createPinnedLookup(["93.184.216.34", "2001:db8::1"])(
      "example.com",
      { all: true },
      callback,
    );
    createPinnedLookup(["93.184.216.34"])("example.com", {}, callback);

    expect(callback.mock.calls).toEqual([
      [
        null,
        [
          { address: "93.184.216.34", family: 4 },
          { address: "2001:db8::1", family: 6 },
        ],
      ],
      [null, "93.184.216.34", 4],
    ]);
  });
});

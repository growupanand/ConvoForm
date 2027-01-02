import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

const captureMock = mock();
const flushMock = mock(() => Promise.resolve());

mock.module("posthog-node", () => ({
  PostHog: class MockPostHog {
    capture = captureMock;
    flush = flushMock;
    identify = mock();
    captureException = mock();
  },
}));

const withTracingMock = mock((model: unknown, ..._rest: unknown[]) => model);
mock.module("@posthog/ai", () => ({ withTracing: withTracingMock }));

describe("PosthogAnalyticsProvider", () => {
  beforeEach(() => {
    captureMock.mockClear();
    flushMock.mockClear();
    process.env.NEXT_PUBLIC_POSTHOG_KEY = "phc_test";
    process.env.NEXT_PUBLIC_POSTHOG_HOST = "https://us.i.posthog.com";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = undefined;
    process.env.NEXT_PUBLIC_POSTHOG_HOST = undefined;
  });

  it("awaits flush after capture with explicit distinctId", async () => {
    const { PosthogAnalyticsProvider } = await import(
      "../src/providers/posthogAnalyticsProvider"
    );
    const provider = new PosthogAnalyticsProvider();

    await provider.track("user:create", {
      distinctId: "user_abc",
      properties: {
        email: "growupanand@gmail.com",
        userId: "user_abc",
        method: "email",
      },
    });

    expect(captureMock).toHaveBeenCalledWith(
      expect.objectContaining({
        distinctId: "user_abc",
        event: "user:create",
      }),
    );
    expect(flushMock).toHaveBeenCalled();
  });

  it("adds the server host so the localhost test account filter can match", async () => {
    const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";

    try {
      const { PosthogAnalyticsProvider } = await import(
        "../src/providers/posthogAnalyticsProvider"
      );
      await new PosthogAnalyticsProvider().track("formField:reach", {
        distinctId: "conv_1",
      });

      const [event] = captureMock.mock.calls[0] as [
        { properties: { $host: string } },
      ];
      // Same expression as the PostHog project filter.
      expect(event.properties.$host).toMatch(/^(localhost|127\.0\.0\.1)($|:)/);
    } finally {
      if (originalAppUrl === undefined) {
        // biome-ignore lint/performance/noDelete: assigning undefined stores a string
        delete process.env.NEXT_PUBLIC_APP_URL;
      } else {
        process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
      }
    }
  });

  it("keeps the employee flag of events identified by a conversation id", async () => {
    const { PosthogAnalyticsProvider } = await import(
      "../src/providers/posthogAnalyticsProvider"
    );
    const provider = new PosthogAnalyticsProvider();

    await provider.track("formField:reach", {
      distinctId: "conv_1",
      properties: { isUserEmployee: true },
    });
    await provider.track("formField:reach", { distinctId: "conv_2" });

    expect(
      captureMock.mock.calls.map(([event]) => event.properties.isUserEmployee),
    ).toEqual([true, false]);
  });

  it("skips capture when distinctId is missing", async () => {
    const warnMock = mock(() => undefined);
    const originalWarn = console.warn;
    console.warn = warnMock;

    try {
      const { PosthogAnalyticsProvider } = await import(
        "../src/providers/posthogAnalyticsProvider"
      );
      const provider = new PosthogAnalyticsProvider();

      await provider.track("conversation:update", {
        properties: { formId: "form_1" },
      });

      expect(captureMock).not.toHaveBeenCalled();
      expect(warnMock).toHaveBeenCalled();
    } finally {
      console.warn = originalWarn;
    }
  });

  it("keeps prompts and answers out of model tracing", async () => {
    const { PosthogAnalyticsProvider } = await import(
      "../src/providers/posthogAnalyticsProvider"
    );

    new PosthogAnalyticsProvider().createTracedModel({} as never, {
      conversationId: "conv_1",
    });

    expect(withTracingMock.mock.calls[0]?.[2]).toMatchObject({
      posthogPrivacyMode: true,
    });
  });
});

import { createTRPCClient, httpLink } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "../router/root";
import { getInternalBaseUrl } from "../utils/url";

export const trpcFetchClient = createTRPCClient<AppRouter>({
  links: [
    httpLink({
      url: `${getInternalBaseUrl()}/api/trpc`,
      transformer: superjson,
      headers: async () => {
        return {};
      },
      fetch: async (url, options) => {
        const body = options?.body;
        const headers = new Headers(options?.headers);

        if (body && typeof body === "string") {
          try {
            const { INTERNAL_SIGNATURE_HEADER, signInternalRequest } =
              await import("@convoform/common");
            const { env } = await import("../env");

            const signature = await signInternalRequest(
              { method: options?.method ?? "POST", url: String(url), body },
              env.INTERNAL_EMAIL_API_SECRET,
            );
            headers.set(INTERNAL_SIGNATURE_HEADER, signature);
          } catch (error) {
            console.error("Failed to sign request:", error);
          }
        }

        return fetch(
          url as any,
          {
            ...options,
            headers,
          } as any,
        );
      },
    }),
  ],
});

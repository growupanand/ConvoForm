# Runs the realtime server on your own machine with `workerd`, the runtime
# behind Cloudflare Workers. On Cloudflare itself, wrangler.toml is used.
#
# Live updates are only passed on, never stored, so the Durable Object keeps
# its state in memory. Webhook retries need Cloudflare and are not part of this.
using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (name = "realtime", worker = .realtime),
    # The web app is usually on a private Docker network.
    (name = "internet", network = (
      allow = ["public", "private"],
      tlsOptions = (trustBrowserCas = true),
    )),
  ],
  sockets = [(name = "http", address = "*:8787", http = (), service = "realtime")],
);

const realtime :Workerd.Worker = (
  modules = [(name = "worker.js", esModule = embed "dist/worker.js")],
  compatibilityDate = "2026-10-01",
  bindings = [
    (name = "REALTIME", durableObjectNamespace = "RealtimeHub"),
    (name = "NEXT_PUBLIC_APP_URL", fromEnvironment = "NEXT_PUBLIC_APP_URL"),
    (name = "INTERNAL_EMAIL_API_SECRET", fromEnvironment = "INTERNAL_EMAIL_API_SECRET"),
    (name = "ALLOWED_ORIGINS", fromEnvironment = "ALLOWED_ORIGINS"),
  ],
  durableObjectNamespaces = [
    (className = "RealtimeHub", uniqueKey = "convoform-realtime", enableSql = true),
  ],
  durableObjectStorage = (inMemory = void),
);

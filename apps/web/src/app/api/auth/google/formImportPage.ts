/**
 * The page shown in the Google popup after the form import is approved. It
 * hands the access token to the ConvoForm tab that opened it and closes.
 *
 * The token is only posted to this page's own origin, so a popup opened by
 * another website never delivers it.
 */
export function createFormImportResponse(accessToken: string): Response {
  const nonce = crypto.randomUUID();
  const message = toScriptLiteral({
    type: "GOOGLE_AUTH_SUCCESS",
    token: accessToken,
  });

  return new Response(
    `<!doctype html>
<html>
  <head>
    <script nonce="${nonce}">
      window.opener?.postMessage(${message}, window.location.origin);
      window.close();
    </script>
  </head>
  <body>Authentication successful. You can close this window.</body>
</html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; frame-ancestors 'none'`,
      },
    },
  );
}

/** JSON that cannot close the surrounding script tag. */
function toScriptLiteral(value: unknown) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

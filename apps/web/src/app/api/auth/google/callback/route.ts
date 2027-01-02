import { getFrontendBaseUrl } from "@/lib/url";
import { appRouter, createCaller, createTRPCContext } from "@convoform/api";
import { getGoogleOAuthFlow } from "@convoform/api/src/lib/googleOAuthState";
import { redirect } from "next/navigation";
import { type NextRequest, NextResponse } from "next/server";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_REDIRECT_URI =
  process.env.GOOGLE_REDIRECT_URI ??
  `${getFrontendBaseUrl()}/api/auth/google/callback`;

export async function GET(request: NextRequest) {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REDIRECT_URI) {
    return NextResponse.json(
      { error: "Google authentication is not properly configured." },
      { status: 500 },
    );
  }
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  if (!code) {
    return NextResponse.json({ error: "No code provided" }, { status: 400 });
  }

  // Handle Integration Flow (Server-side)
  if (state && getGoogleOAuthFlow(state) === "integration_google_sheets") {
    let result = "success=true";
    try {
      const ctx = await createTRPCContext({ req: request });
      const caller = createCaller(appRouter)(ctx);

      await caller.integration.callback({
        provider: "google_sheets",
        code,
        state,
      });
    } catch (error) {
      console.error("Integration callback error:", error);
      result = "error=Failed to connect";
    }

    // `redirect` throws, so it must stay outside the try block.
    return redirect(`${getFrontendBaseUrl()}/settings/integrations?${result}`);
  }

  // Handle Form Import Flow (Client-side / Popup)
  // This defaults to correct behavior if state is 'import_mode' or missing (legacy)
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: GOOGLE_REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok) {
      // If the token exchange fails, it might be due to checking the wrong flow or invalid code
      // But since we are here, we handle it as error
      throw new Error(tokenData.error || "Failed to exchange code for token");
    }

    // We'll send the token back to the parent window
    return new Response(
      `
      <html>
        <head>
          <script>
            window.opener.postMessage({ 
              type: 'GOOGLE_AUTH_SUCCESS', 
              token: '${tokenData.access_token}' 
            }, '*');
            window.close();
          </script>
        </head>
        <body>Authentication successful. You can close this window.</body>
      </html>
      `,
      {
        headers: {
          "Content-Type": "text/html",
        },
      },
    );
  } catch (error) {
    console.error("Google auth callback error:", error);
    return NextResponse.json(
      { error: "Authentication failed" },
      { status: 500 },
    );
  }
}

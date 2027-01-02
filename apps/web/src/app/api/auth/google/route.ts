import { createTRPCContext } from "@convoform/api";
import { createGoogleOAuthState } from "@convoform/api/src/lib/googleOAuthState";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

/** Starts the Google sign-in for importing a form. Opened in a popup. */
export async function GET(request: NextRequest) {
  const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
  const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI;

  if (!GOOGLE_CLIENT_ID || !GOOGLE_REDIRECT_URI) {
    return new Response("Google authentication is not properly configured.", {
      status: 500,
    });
  }

  const scopes = [
    "https://www.googleapis.com/auth/drive.file",
    "https://www.googleapis.com/auth/forms.body.readonly",
  ];

  const ctx = await createTRPCContext({ req: request });
  if (!ctx.auth.session) {
    return new Response("Sign in to ConvoForm first.", { status: 401 });
  }
  const state = await createGoogleOAuthState(
    { flow: "form_import", sessionId: ctx.auth.session.id },
    ctx,
  );

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.append("client_id", GOOGLE_CLIENT_ID);
  authUrl.searchParams.append("redirect_uri", GOOGLE_REDIRECT_URI);
  authUrl.searchParams.append("response_type", "code");
  authUrl.searchParams.append("scope", scopes.join(" "));
  authUrl.searchParams.append("access_type", "offline");
  authUrl.searchParams.append("prompt", "consent");
  authUrl.searchParams.append("state", state);

  return redirect(authUrl.toString());
}

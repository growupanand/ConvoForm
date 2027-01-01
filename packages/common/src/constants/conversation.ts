/**
 * How long an external channel conversation (no websocket lifecycle) stays
 * active after its last update. Web conversations use isInProgress instead.
 */
export const ACTIVE_CONVERSATION_WINDOW_MS = 30 * 60 * 1000;

/**
 * After this long without an update, isInProgress is no longer trusted. The
 * event that clears it is lost when the websocket server restarts or the
 * network drops, and the conversation would look active forever.
 */
export const STALE_IN_PROGRESS_MS = 24 * 60 * 60 * 1000;

/** Form id of the public landing-page demo form. */
export const DEMO_FORM_ID = "demo";

/**
 * Shown when a form reached its daily limit. The web form recognises this exact
 * text and shows a translated version.
 */
export const DAILY_RESPONSE_LIMIT_MESSAGE =
  "This form has reached its limit for today. Please try again tomorrow.";

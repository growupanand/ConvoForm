export const isUserEmployee = (userIdOrEmail: string) => {
  return ["growupanand@gmail.com"].includes(userIdOrEmail);
};

/**
 * Host the server runs for. Server events have no browser `$host`, so without
 * it the project's "exclude localhost" test account filter cannot match them.
 */
export const getServerHost = (): string | undefined => {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL;
  if (!appUrl) return undefined;

  try {
    return new URL(appUrl.includes("://") ? appUrl : `https://${appUrl}`).host;
  } catch {
    return undefined;
  }
};

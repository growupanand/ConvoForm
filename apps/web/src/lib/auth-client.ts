import {
  accessControl,
  organizationRoles,
} from "@convoform/api/src/lib/permissions";
import {
  magicLinkClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  plugins: [
    organizationClient({ ac: accessControl, roles: organizationRoles }),
    magicLinkClient(),
  ],
});

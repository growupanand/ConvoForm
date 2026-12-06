import { render } from "@react-email/render";
import { CONTINUE_ON_DESKTOP_SUBJECT } from "./continueOnDesktop";
import { ResendProvider } from "./providers/resend";
import { ContinueOnDesktopEmail } from "./templates/continue-on-desktop-email";
import {
  FormResponseEmail,
  type FormResponseEmailProps,
} from "./templates/form-response-email";
import {
  MAGIC_LINK_SUBJECT,
  MagicLinkEmail,
} from "./templates/magic-link-email";
import { OrganizationInvitationEmail } from "./templates/organization-invitation-email";
import type { EmailProvider, SendEmailOptions } from "./types";

export * from "./types";
export * from "./providers/resend";
export * from "./webhook";
export * from "./env";

const emailProvider = new ResendProvider();

export async function sendEmail(
  options: SendEmailOptions,
  provider: EmailProvider = emailProvider,
) {
  return provider.sendEmail(options);
}

export async function sendFormResponseEmail(
  {
    to,
    formName,
    responseId,
    respondentEmail,
    currentFieldResponses,
    transcript,
    metadata,
    responseLink,
  }: FormResponseEmailProps & { to: string },
  provider: EmailProvider = emailProvider,
) {
  const subject = `New response for ${formName}`;

  const html = await render(
    FormResponseEmail({
      formName,
      responseId,
      respondentEmail: respondentEmail ?? to,
      responseLink,
      currentFieldResponses,
      transcript,
      metadata,
    }),
  );

  await sendEmail(
    {
      to,
      subject,
      html,
    },
    provider,
  );
}

export async function sendContinueOnDesktopEmail(
  { to }: { to: string },
  provider: EmailProvider = emailProvider,
) {
  const html = await render(ContinueOnDesktopEmail());

  await sendEmail(
    {
      to,
      subject: CONTINUE_ON_DESKTOP_SUBJECT,
      html,
    },
    provider,
  );
}

export async function sendMagicLinkEmail(
  { to, url }: { to: string; url: string },
  provider: EmailProvider = emailProvider,
) {
  const html = await render(MagicLinkEmail({ url }));

  await sendEmail(
    {
      to,
      subject: MAGIC_LINK_SUBJECT,
      html,
      text: `Sign in to ConvoForm: ${url}`,
    },
    provider,
  );
}

export async function sendOrganizationInvitationEmail(
  {
    to,
    organizationName,
    inviterName,
    role,
    url,
  }: {
    to: string;
    organizationName: string;
    inviterName: string;
    role: string;
    url: string;
  },
  provider: EmailProvider = emailProvider,
) {
  const subject = `Join ${organizationName} on ConvoForm`;
  const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);
  const html = await render(
    OrganizationInvitationEmail({
      organizationName,
      inviterName,
      role,
      url,
    }),
  );

  await sendEmail(
    {
      to,
      subject,
      html,
      text: `${inviterName} invited you to join ${organizationName} as ${roleLabel}. Accept the invitation: ${url}`,
    },
    provider,
  );
}

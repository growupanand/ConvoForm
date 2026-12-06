import { Heading } from "@react-email/components";

import { Button } from "../ui/button";
import { Layout } from "../ui/layout";
import { Text } from "../ui/text";

export function OrganizationInvitationEmail({
  organizationName,
  inviterName,
  role,
  url,
}: {
  organizationName: string;
  inviterName: string;
  role: string;
  url: string;
}) {
  const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);

  return (
    <Layout preview={`Join ${organizationName} on ConvoForm`}>
      <Heading
        style={{
          color: "#111827",
          fontSize: "24px",
          fontWeight: 700,
          lineHeight: "32px",
          margin: "0 0 16px",
        }}
      >
        Join {organizationName} on ConvoForm
      </Heading>
      <Text>
        {inviterName} invited you to join the {organizationName} organization as{" "}
        {roleLabel}. ConvoForm is where the team builds and shares
        conversational forms.
      </Text>
      <Button href={url} style={{ margin: "8px 0 24px" }}>
        Accept invitation
      </Button>
      <Text>
        This invitation expires in 48 hours. If you were not expecting it, you
        can safely ignore this email.
      </Text>
    </Layout>
  );
}

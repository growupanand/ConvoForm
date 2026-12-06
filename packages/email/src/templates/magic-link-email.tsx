import { Heading } from "@react-email/components";

import { Button } from "../ui/button";
import { Layout } from "../ui/layout";
import { Text } from "../ui/text";

export const MAGIC_LINK_SUBJECT = "Your ConvoForm sign-in link";

export function MagicLinkEmail({ url }: { url: string }) {
  return (
    <Layout preview={MAGIC_LINK_SUBJECT}>
      <Heading
        style={{
          color: "#111827",
          fontSize: "24px",
          fontWeight: 700,
          lineHeight: "32px",
          margin: "0 0 16px",
        }}
      >
        Sign in to ConvoForm
      </Heading>
      <Text>
        Click the button below to sign in. This link expires in 5 minutes and
        can only be used once.
      </Text>
      <Button href={url} style={{ margin: "8px 0 24px" }}>
        Sign in to ConvoForm
      </Button>
      <Text>
        If you did not request this link, you can safely ignore this email.
      </Text>
    </Layout>
  );
}

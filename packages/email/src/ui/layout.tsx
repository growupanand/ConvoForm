import {
  Body,
  Container,
  Head,
  Html,
  Preview,
  Tailwind,
} from "@react-email/components";
import type * as React from "react";

interface LayoutProps {
  preview?: string;
  children: React.ReactNode;
}

export const Layout = ({ preview, children }: LayoutProps) => {
  return (
    <Html>
      <Head />
      {preview && <Preview>{preview}</Preview>}
      <Tailwind>
        <Body style={main}>
          <Container style={container}>
            <div style={brandRow}>
              <span style={brandMark} />
              <span>ConvoForm</span>
            </div>
            {children}
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

const main = {
  backgroundColor: "#ffffff",
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,"Helvetica Neue",sans-serif',
};

const container = {
  margin: "0 auto",
  padding: "20px 0 48px",
};

const brandRow = {
  color: "#0f172a",
  fontSize: "20px",
  fontWeight: 700,
  letterSpacing: "-0.02em",
  margin: "0 0 24px",
};

const brandMark = {
  backgroundColor: "#2563eb",
  borderRadius: "999px",
  display: "inline-block",
  height: "8px",
  marginRight: "8px",
  verticalAlign: "middle",
  width: "22px",
};

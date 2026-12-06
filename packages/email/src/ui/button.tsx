import { Button as ReactEmailButton } from "@react-email/components";
import type * as React from "react";

interface ButtonProps {
  children: React.ReactNode;
  href: string;
  style?: React.CSSProperties;
}

export const Button = ({ children, href, style }: ButtonProps) => {
  return (
    <ReactEmailButton style={{ ...button, ...style }} href={href}>
      {children}
    </ReactEmailButton>
  );
};

const button = {
  backgroundColor: "#2563eb",
  borderRadius: "999px",
  color: "#fff",
  display: "inline-block",
  fontSize: "15px",
  fontWeight: 600,
  padding: "14px 24px",
  textAlign: "center" as const,
  textDecoration: "none",
};

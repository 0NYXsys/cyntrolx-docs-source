// Rewritten for CyntrolX Docs (2026-11-14) on the shared e-mail layout.
import React from "react";

import { Section, Text } from "react-email";

import type { BrandLogo as ResolvedBrandLogo } from "@/cx/branding";

import { EmailLayout, EmailText, emailColors } from "./shared/layout";

export default function OtpEmailVerification({
  email = "lena.berg@contoso.example",
  code = "482915",
  isDataroom = false,
}: {
  email: string;
  code: string;
  isDataroom: boolean;
  logo?: ResolvedBrandLogo;
}) {
  const item = isDataroom ? "data room" : "document";
  return (
    <EmailLayout
      preview={`${code} is your verification code`}
      eyebrow="Verification"
      title="Your verification code"
      footer={
        <>
          This code was requested for {email} and expires in 10 minutes. If you
          did not request it, ignore this e-mail.
        </>
      }
    >
      <EmailText>
        Enter this code to open the {item} that was shared with you.
      </EmailText>
      <Section
        style={{
          backgroundColor: emailColors.canvas,
          border: `1px solid ${emailColors.line}`,
          borderRadius: "7px",
          padding: "14px 0",
          margin: "6px 0 10px",
          textAlign: "center",
        }}
      >
        <Text
          style={{
            margin: 0,
            fontSize: "28px",
            fontWeight: 600,
            letterSpacing: "0.3em",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
            color: emailColors.ink,
          }}
        >
          {code}
        </Text>
      </Section>
    </EmailLayout>
  );
}

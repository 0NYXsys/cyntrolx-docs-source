// CyntrolX Docs: shared e-mail layout, in the CyntrolX e-mail design of the platform
// (cyntrolx-new-beta shared/lib/mail/engine.ts): the CyntrolX logo PNG from platform.cyntrolx.com
// above a white card on #f5f4f8, the violet button with 5px corners, Helvetica/Arial, and a footer
// with the reason the recipient got the e-mail, the Trust center, Status, Privacy and Terms links
// and the company line of cyntrolx.com. No tracking pixel; the logo is the only remote image.
// Light only: the templates set their own inline colours.
import React from "react";

import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "react-email";

const FONT = "Helvetica, Arial, sans-serif";

/** The logo every CyntrolX e-mail carries, served by the platform Worker with a year of immutable cache. */
export const EMAIL_LOGO = {
  src: "https://platform.cyntrolx.com/media/email/cyntrolx-logo-light-v1-2x.png",
  width: 140,
  height: 30,
  alt: "CyntrolX",
};

const FOOTER_LINKS: [string, string][] = [
  ["Trust center", "https://trust.cyntrolx.com"],
  ["Status", "https://status.cyntrolx.com"],
  ["Privacy", "https://cyntrolx.com/privacy"],
  ["Terms", "https://cyntrolx.com/terms"],
];

export const emailColors = {
  ink: "#191724",
  body: "#3b3648",
  muted: "#6f6880",
  line: "#e9e6f0",
  border: "#e8e4ed",
  link: "#6937a6",
  violet: "#713dff",
  canvas: "#f5f4f8",
  mintDeep: "#247c72",
};

export function EmailLayout({
  preview,
  eyebrow,
  title,
  children,
  footer,
}: {
  preview: string;
  eyebrow?: string;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const footerText = {
    margin: "0 0 10px",
    fontFamily: FONT,
    fontSize: "12px",
    lineHeight: "1.6",
    color: emailColors.muted,
  };
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <meta name="x-apple-disable-message-reformatting" />
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: emailColors.canvas,
          margin: 0,
          padding: "32px 12px",
          fontFamily: FONT,
          color: emailColors.body,
        }}
      >
        <Container style={{ width: "100%", maxWidth: "600px" }}>
          <Section style={{ padding: "0 4px 18px" }}>
            <Row>
              <Column style={{ width: `${EMAIL_LOGO.width}px`, verticalAlign: "middle" }}>
                <Link href="https://cyntrolx.com" style={{ textDecoration: "none", color: emailColors.ink }}>
                  <Img
                    src={EMAIL_LOGO.src}
                    width={EMAIL_LOGO.width}
                    height={EMAIL_LOGO.height}
                    alt={EMAIL_LOGO.alt}
                    style={{
                      display: "block",
                      border: 0,
                      fontFamily: FONT,
                      fontSize: "18px",
                      lineHeight: "30px",
                      fontWeight: 700,
                      letterSpacing: "2px",
                      textTransform: "uppercase",
                      color: emailColors.ink,
                    }}
                  />
                </Link>
              </Column>
              <Column
                style={{
                  verticalAlign: "middle",
                  paddingLeft: "10px",
                  fontFamily: FONT,
                  fontSize: "15px",
                  lineHeight: "30px",
                  color: emailColors.muted,
                }}
              >
                Docs
              </Column>
            </Row>
          </Section>
          <Section
            style={{
              backgroundColor: "#ffffff",
              border: `1px solid ${emailColors.border}`,
              borderRadius: "8px",
              padding: "32px 32px 22px",
            }}
          >
            {eyebrow ? (
              <Text
                style={{
                  margin: "0 0 6px",
                  fontFamily: FONT,
                  fontSize: "12px",
                  lineHeight: "1.4",
                  color: emailColors.muted,
                }}
              >
                {eyebrow}
              </Text>
            ) : null}
            <Text
              style={{
                margin: "0 0 14px",
                fontFamily: FONT,
                fontSize: "22px",
                lineHeight: "1.3",
                fontWeight: 600,
                letterSpacing: "-0.01em",
                color: emailColors.ink,
              }}
            >
              {title}
            </Text>
            {children}
          </Section>
          <Section style={{ padding: "18px 6px 0" }}>
            <Text style={footerText}>
              {footer ??
                "You receive this e-mail because of your notification settings in CyntrolX Docs."}
            </Text>
            <Text style={footerText}>
              {FOOTER_LINKS.map(([label, href], i) => (
                <React.Fragment key={href}>
                  {i > 0 ? "  ·  " : null}
                  <Link href={href} style={{ color: emailColors.link, textDecoration: "underline" }}>
                    {label}
                  </Link>
                </React.Fragment>
              ))}
            </Text>
            <Text style={{ ...footerText, margin: 0 }}>
              © {new Date().getUTCFullYear()} CyntrolX. All rights reserved.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export function EmailText({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        margin: "0 0 14px",
        fontFamily: FONT,
        fontSize: "15px",
        lineHeight: "1.6",
        color: emailColors.body,
      }}
    >
      {children}
    </Text>
  );
}

export function EmailButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Section style={{ margin: "6px 0 20px" }}>
      <Button
        href={href}
        style={{
          backgroundColor: emailColors.violet,
          color: "#ffffff",
          borderRadius: "5px",
          padding: "12px 22px",
          fontFamily: FONT,
          fontSize: "14px",
          lineHeight: "20px",
          fontWeight: 600,
          textDecoration: "none",
        }}
      >
        {children}
      </Button>
    </Section>
  );
}

export function EmailFacts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <Section style={{ borderTop: `1px solid ${emailColors.line}`, margin: "4px 0 18px" }}>
      {rows.map(([k, v]) => (
        <Row key={k} style={{ borderBottom: `1px solid ${emailColors.line}` }}>
          <Column
            style={{
              width: "34%",
              padding: "9px 16px 9px 0",
              verticalAlign: "top",
              fontFamily: FONT,
              fontSize: "13px",
              lineHeight: "1.4",
              color: emailColors.muted,
            }}
          >
            {k}
          </Column>
          <Column
            style={{
              padding: "9px 0",
              fontFamily: FONT,
              fontSize: "14px",
              lineHeight: "1.45",
              fontWeight: 600,
              color: emailColors.ink,
              wordBreak: "break-word",
            }}
          >
            {v}
          </Column>
        </Row>
      ))}
    </Section>
  );
}

/** Absolute URL into the app for links in e-mails. */
export function appLink(path: string): string {
  const base = (
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.NEXTAUTH_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

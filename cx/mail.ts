// CyntrolX Docs - outbound mail over SMTP.
// Works with any SMTP relay (Amazon SES SMTP, Postfix, Mailpit in development).
import type { JSXElementConstructor, ReactElement } from "react";

import nodemailer, { type Transporter } from "nodemailer";

import { PRODUCT_NAME } from "./brand";

export type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  user?: string;
  pass?: string;
  from: string;
  replyTo?: string;
};

type Env = Record<string, string | undefined>;

export function readMailConfig(env: Env = process.env): MailConfig | null {
  const host = env.SMTP_HOST?.trim();
  if (!host) return null;
  const port = Number.parseInt(env.SMTP_PORT ?? "587", 10);
  const secure = env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465;
  const fromAddress = env.SMTP_FROM?.trim();
  if (!fromAddress) throw new Error("SMTP_FROM is not set");
  return {
    host,
    port,
    secure,
    // STARTTLS is mandatory unless explicitly disabled (local test relays).
    requireTLS: !secure && env.SMTP_REQUIRE_TLS !== "false",
    user: env.SMTP_USER || undefined,
    pass: env.SMTP_PASSWORD || undefined,
    from: fromAddress.includes("<")
      ? fromAddress
      : `${env.SMTP_FROM_NAME?.trim() || PRODUCT_NAME} <${fromAddress}>`,
    replyTo: env.SMTP_REPLY_TO?.trim() || undefined,
  };
}

let cached: { key: string; transport: Transporter } | undefined;

function transportFor(config: MailConfig): Transporter {
  const key = JSON.stringify([config.host, config.port, config.user]);
  if (cached?.key !== key) {
    cached = {
      key,
      transport: nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        requireTLS: config.requireTLS,
        auth:
          config.user && config.pass
            ? { user: config.user, pass: config.pass }
            : undefined,
      }),
    };
  }
  return cached.transport;
}

export type SendEmailInput = {
  to: string;
  subject: string;
  react: ReactElement<any, string | JSXElementConstructor<any>>;
  from?: string;
  cc?: string | string[];
  replyTo?: string;
  unsubscribeUrl?: string;
  idempotencyKey?: string;
  // Accepted for call-site compatibility; they no longer select a sender.
  marketing?: boolean;
  system?: boolean;
  verify?: boolean;
  test?: boolean;
  scheduledAt?: string;
};

export async function renderEmail(react: SendEmailInput["react"]) {
  const { render, toPlainText } = await import("react-email");
  const html = await render(react);
  return { html, text: toPlainText(html) };
}

export async function sendEmail(input: SendEmailInput) {
  const config = readMailConfig();
  if (!config) {
    throw new Error("Mail is not configured: set SMTP_HOST and SMTP_FROM");
  }
  const { html, text } = await renderEmail(input.react);
  const info = await transportFor(config).sendMail({
    from: input.from ?? config.from,
    to: input.to,
    cc: input.cc,
    replyTo: input.replyTo ?? config.replyTo,
    subject: input.subject,
    html,
    text,
    headers: {
      ...(input.idempotencyKey
        ? { "X-Entity-Ref-ID": input.idempotencyKey }
        : {}),
      ...(input.unsubscribeUrl
        ? {
            "List-Unsubscribe": `<${input.unsubscribeUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          }
        : {}),
    },
  });
  return { id: info.messageId as string };
}

export function mailConfigured(): boolean {
  try {
    return readMailConfig() !== null;
  } catch {
    return false;
  }
}

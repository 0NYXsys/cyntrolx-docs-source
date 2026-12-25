// CyntrolX Docs (2026-11-14): click-through agreements (NDA).
//
// A link can require the visitor to accept an agreement whose content is a
// URL or inline text. Acceptance is recorded as an AgreementResponse row.
// Upstream also offered e-signature agreements through an external signing
// service; those are not part of this product, so an agreement stored with
// that type is refused rather than silently treated as accepted.
import prisma from "@/lib/prisma";

export class AgreementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgreementError";
  }
}

type AgreementKind = {
  signingProvider?: string | null;
  contentType?: string | null;
};

/** True for e-signature agreements, which this build cannot serve. */
export const isSigningAgreement = ({ signingProvider, contentType }: AgreementKind) =>
  signingProvider === "DOCUMENSO" || contentType === "SIGNING";

/** A response counts as accepted once it reached SIGNED or COMPLETED. */
export const getAgreementResponseSignedState = (signingStatus?: string | null) =>
  signingStatus === "SIGNED" || signingStatus === "COMPLETED";

export const normalizeSignerEmail = (email?: string | null): string | null => {
  if (typeof email !== "string") return null;
  const value = email.trim().toLowerCase();
  return value ? value : null;
};

export const normalizeSignerName = (name?: string | null): string | null => {
  if (typeof name !== "string") return null;
  const value = name.trim();
  return value ? value : null;
};

export type AgreementAccessInput = {
  agreement: AgreementKind & { id: string; requireName?: boolean | null };
  linkId: string;
  agreementResponseId?: string | null;
  hasConfirmedAgreement?: boolean | null;
  signerEmail?: string | null;
  signerName?: string | null;
  requireSignerEmail?: boolean;
  requireSignerName?: boolean;
  skipSignerIdentityCheck?: boolean;
};

/**
 * Return the acceptance record that lets a visitor through, creating it when
 * the visitor has just ticked the box. Throws AgreementError when access must
 * be refused.
 */
export async function ensureAgreementResponseForAccess(input: AgreementAccessInput) {
  const { agreement, linkId } = input;
  if (isSigningAgreement(agreement)) {
    throw new AgreementError(
      "This link uses an e-signature agreement, which is not available. Ask the sender to switch it to a standard agreement.",
    );
  }

  const email = normalizeSignerEmail(input.signerEmail);
  const name = normalizeSignerName(input.signerName);

  // A previously recorded acceptance for the same link and agreement.
  if (input.agreementResponseId) {
    const existing = await prisma.agreementResponse.findFirst({
      where: {
        id: input.agreementResponseId,
        agreementId: agreement.id,
        linkId,
      },
    });
    if (
      existing &&
      getAgreementResponseSignedState(existing.signingStatus) &&
      (input.skipSignerIdentityCheck ||
        !email ||
        !existing.signerEmail ||
        existing.signerEmail === email)
    ) {
      return existing;
    }
  }

  if (!input.hasConfirmedAgreement) {
    throw new AgreementError("You need to accept the agreement to continue.");
  }
  if (input.requireSignerEmail && !email) {
    throw new AgreementError("Enter your e-mail address to accept the agreement.");
  }
  if ((input.requireSignerName ?? agreement.requireName) && !name) {
    throw new AgreementError("Enter your name to accept the agreement.");
  }

  const now = new Date();
  return prisma.agreementResponse.create({
    data: {
      agreementId: agreement.id,
      linkId,
      signerEmail: email,
      signerName: name,
      signingStatus: "SIGNED",
      signedAt: now,
      completedAt: now,
    },
  });
}

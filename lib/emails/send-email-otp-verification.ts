// Modified for CyntrolX Docs (2026-11-14): sent over SMTP with the product
// branding; per-team sender addresses and brand logos were removed.
import { sendEmail } from "@/lib/resend";

import OtpEmailVerification from "@/components/emails/otp-verification";

export type OtpBrandContext = {
  linkBrandId?: string | null;
  dataroomBrandId?: string | null;
};

export const sendOtpVerificationEmail = async (
  email: string,
  code: string,
  isDataroom: boolean = false,
  _teamId: string,
  _brandContext?: OtpBrandContext,
) => {
  try {
    await sendEmail({
      to: email,
      subject: `${code} is your verification code`,
      react: OtpEmailVerification({ email, code, isDataroom }),
      verify: true,
    });
  } catch (e) {
    console.error(e);
  }
};

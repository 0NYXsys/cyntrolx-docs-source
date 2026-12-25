import { Metadata } from "next";

import NotFound from "@/pages/404";
import { format } from "date-fns";
import { ClockIcon, MailIcon } from "lucide-react";

import prisma from "@/lib/prisma";
import { verifyJWT } from "@/lib/utils/generate-jwt";

import { ProductWordmark } from "@/components/shared/product-wordmark";
import { SourceLink } from "@/components/shared/source-link";

import { LoginIllustration } from "../../login/login-illustration";
import AcceptInvitationButton from "./AcceptInvitationButton";
import InvitationStatusContent from "./InvitationStatusContent";
import CleanUrlOnExpire from "./status/ClientRedirect";

// Rewritten presentation for CyntrolX Docs (2026-11-14).
export const metadata: Metadata = {
  title: "Accept invitation | CyntrolX Docs",
  description: "Accept your workspace invitation on CyntrolX Docs",
  robots: { index: false, follow: false },
};

export default async function VerifyInvitationPage({
  searchParams,
}: {
  // Next.js 15: page props are promises.
  searchParams: Promise<{
    token?: string;
  }>;
}) {
  const { token: jwtToken } = await searchParams;

  if (!jwtToken) {
    return <NotFound />;
  }

  // verify JWT token
  const payload = verifyJWT(jwtToken);

  if (!payload) {
    return <NotFound />;
  }

  const { verification_url, teamId, token, email, expiresAt } = payload;

  // Validate required parameters
  if (!verification_url || !teamId || !token || !email) {
    return <NotFound />;
  }
  const isExpired = expiresAt ? new Date() > new Date(expiresAt) : false;
  let isRevoked = false;
  if (!isExpired) {
    try {
      const invitation = await prisma.invitation.findUnique({
        where: {
          token: token,
        },
      });
      isRevoked = !invitation;
    } catch (error) {
      console.error("Error checking invitation status:", error);
    }
  }
  return (
    <>
      <CleanUrlOnExpire shouldClean={isExpired || isRevoked} />
      <div className="grid min-h-screen w-full bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <section className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
          <ProductWordmark />
          <div className="my-auto w-full max-w-[420px] py-16">
            <p className="cx-eyebrow mb-5">Workspace invitation</p>
            <h1 className="text-[32px] font-medium leading-[1.1] tracking-[-0.04em]">
              {isExpired || isRevoked
                ? "This invitation is no longer valid"
                : "You are invited to a workspace"}
            </h1>
            {!isExpired && !isRevoked ? (
              <>
                <p className="mt-4 text-[15px] text-muted-foreground">
                  Accept to join the team on CyntrolX Docs. You will sign in
                  with your organisation account.
                </p>
                <div className="mt-6 inline-flex items-center gap-2 rounded-[7px] border border-border bg-card px-4 py-2.5 text-sm">
                  <MailIcon className="h-4 w-4 text-muted-foreground" />
                  {email}
                </div>
                <div className="mt-8 flex flex-col gap-4">
                  <AcceptInvitationButton verificationUrl={verification_url} />
                  {expiresAt ? (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <ClockIcon className="h-4 w-4" />
                      Expires {format(new Date(expiresAt), "d MMM yyyy, HH:mm")}
                    </p>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="mt-6">
                <InvitationStatusContent status={"expired"} />
              </div>
            )}
          </div>
          <footer className="text-xs text-muted-foreground">
            <SourceLink />
          </footer>
        </section>
        <LoginIllustration />
      </div>
    </>
  );
}

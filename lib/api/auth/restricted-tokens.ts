// CyntrolX Docs (2026-11-14): upstream imports this module but did not
// publish it. When a member leaves a team, API tokens they created for that
// team as a person ("user" subject) stop working; machine tokens stay.
import prisma from "@/lib/prisma";

export async function revokeUserBoundTeamTokens(
  userId: string,
  teamId: string,
): Promise<number> {
  const { count } = await prisma.restrictedToken.deleteMany({
    where: { userId, teamId, subjectType: "user" },
  });
  return count;
}

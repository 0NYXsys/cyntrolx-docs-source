// Modified for CyntrolX Docs (2026-11-14): mail is sent over SMTP. This file
// keeps the import path core already uses. There is no marketing audience.
export { sendEmail } from "@/cx/mail";

export const subscribe = async (_email: string): Promise<void> => {};
export const unsubscribe = async (_email: string): Promise<void> => {};

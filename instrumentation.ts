// CyntrolX Docs: runs once when the server starts. In the Node.js runtime it
// starts the background job worker in the same process (PDF page rendering,
// view notifications, digests) unless RUN_WORKER=false. The import sits inside
// the runtime check so the edge bundle never includes Node-only code.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startJobsIfEnabled } = await import("./cx/jobs/boot");
    await startJobsIfEnabled();
  }
}

// CyntrolX Docs - fire-and-forget work inside a long-running Node server.
// The process outlives the request, so a started promise simply runs to
// completion; this wrapper only makes sure a failure is logged instead of
// surfacing as an unhandled rejection.
export function waitUntil(promise: Promise<unknown>): void {
  promise.catch((error) => {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "background task failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  });
}

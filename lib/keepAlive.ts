// Long AI calls (2 December 2026). A story with answered questions can take two minutes or more.
// Something between the browser and the server (Cloudflare's 100-second limit, or Safari) drops a
// request that has sent nothing back for about 100 seconds, so the finished story had nowhere to go
// and the page said "Load failed". This sends a space at once and another every ten seconds while the
// work runs, then the JSON. JSON.parse ignores leading spaces, so the page reads it as before.
// The status code is always 200 once streaming starts; an error carries its real status as httpStatus.
export function keepAlive(work: () => Promise<Response>): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(enc.encode(" "));
      const timer = setInterval(() => {
        try {
          controller.enqueue(enc.encode(" "));
        } catch {
          // The browser has gone. The work carries on and the story is still saved.
        }
      }, 10_000);
      let payload: unknown;
      try {
        const res = await work();
        const body = (await res.json()) as Record<string, unknown>;
        payload = res.status >= 400 ? { ...body, httpStatus: res.status } : body;
      } catch (e) {
        payload = { error: e instanceof Error ? e.message : "Unknown error", httpStatus: 500 };
      } finally {
        clearInterval(timer);
      }
      try {
        controller.enqueue(enc.encode(JSON.stringify(payload)));
        controller.close();
      } catch {
        // Closed by the browser already.
      }
    },
  });
  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

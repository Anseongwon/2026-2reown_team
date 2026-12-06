import { auth } from "@/auth";
import { subscribeChat } from "@/lib/chat-events";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user.id) return new Response(null, { status: 401 });
  const expiresAt = Date.parse(session.expires);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return new Response(null, { status: 401 });
  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array>;
  let timer: ReturnType<typeof setTimeout>;
  let closed = false;
  const release = subscribeChat(session.user.id, (roomId) => {
    if (Date.now() >= expiresAt) finish();
    else if (!closed && (controller.desiredSize ?? 0) > 0) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ roomId })}\n\n`));
    }
  });
  if (!release) return new Response(null, { status: 429, headers: { "Retry-After": "5" } });
  function finish(closeStream = true) {
    if (closed) return;
    closed = true;
    release?.();
    clearTimeout(timer);
    request.signal.removeEventListener("abort", onAbort);
    if (closeStream) controller.close();
  }
  const onAbort = () => finish();
  const stream = new ReadableStream<Uint8Array>({
    start(target) {
      controller = target;
      request.signal.addEventListener("abort", onAbort, { once: true });
      if (request.signal.aborted) {
        finish();
        return;
      }
      controller.enqueue(encoder.encode("retry: 3000\n: connected\n\n"));
      timer = setTimeout(finish, Math.max(0, Math.min(25_000, expiresAt - Date.now())));
    },
    cancel() { finish(false); },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "private, no-store, no-transform", "X-Accel-Buffering": "no" },
  });
}

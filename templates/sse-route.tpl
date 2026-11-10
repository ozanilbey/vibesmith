// Created by create-claude-app for decision pe.realtime=sse. See DECISIONS.md.
// One-way live updates. Clients subscribe with subscribe() from lib/events.ts; server code calls
// publish() from the same file after a mutation. Single process only: on a multi-instance host,
// back the bus with a shared channel (see DECISIONS.md before adding one).
import { eventBus, type AppEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 15_000;
const encoder = new TextEncoder();

function frame(event: AppEvent): Uint8Array {
  return encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event.data ?? null)}\n\n`);
}

export async function GET(request: Request) {
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let unsubscribe = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`retry: 3000\n\n`));
      unsubscribe = eventBus.on((event) => controller.enqueue(frame(event)));
      heartbeat = setInterval(() => controller.enqueue(encoder.encode(`: ping\n\n`)), HEARTBEAT_MS);
      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
        controller.close();
      });
    },
    cancel() {
      clearInterval(heartbeat);
      unsubscribe();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

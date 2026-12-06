export function isChatText(value: unknown): value is string {
  return typeof value === "string" && value.length <= 2000 &&
    value.trim().length > 0 && !/[\u0000\uD800-\uDFFF]/u.test(value) && [...value].length <= 1000;
}

export async function readChatJson(request: Request): Promise<unknown> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode()) as unknown;
      bytes += value.byteLength;
      if (bytes > 8192) {
        await reader.cancel().catch(() => undefined);
        throw new RangeError("Chat request too large");
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

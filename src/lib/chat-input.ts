export const CHAT_MAX_CHARACTERS = 1000;

export function countChatCharacters(value: string) {
  return [...value].length;
}

export function limitChatDraft(value: string) {
  return value.length <= CHAT_MAX_CHARACTERS ? value : [...value].slice(0, CHAT_MAX_CHARACTERS).join("");
}

export function isChatText(value: unknown): value is string {
  return typeof value === "string" && value.length <= CHAT_MAX_CHARACTERS * 2 &&
    value.trim().length > 0 && !/[\u0000\uD800-\uDFFF]/u.test(value) && countChatCharacters(value) <= CHAT_MAX_CHARACTERS;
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

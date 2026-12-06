import assert from "node:assert/strict";
import test from "node:test";
import { CHAT_MAX_CHARACTERS, countChatCharacters, isChatText, limitChatDraft, readChatJson } from "../src/lib/chat-input.ts";
import { combineUnread } from "../src/lib/chat-unread.ts";
import { clientIpFromTrustedHeader } from "../src/lib/client-ip.ts";

test("inquiry and chat accept the same Unicode character limit", () => {
  const emoji = String.fromCodePoint(0x1f600);
  const atLimit = emoji.repeat(CHAT_MAX_CHARACTERS);
  assert.equal(countChatCharacters(atLimit), CHAT_MAX_CHARACTERS);
  assert.equal(isChatText(atLimit), true);
  assert.equal(isChatText(atLimit + "a"), false);
  assert.equal(limitChatDraft(atLimit + "a"), atLimit);
  assert.equal(isChatText("  "), false);
  assert.equal(isChatText(String.fromCharCode(0)), false);
  assert.equal(isChatText(String.fromCharCode(0xd800)), false);
});

test("chat JSON accepts a valid message and rejects an oversize request", async () => {
  const request = (body) => new Request("http://localhost", { method: "POST", body });
  const content = String.fromCodePoint(0x1f600).repeat(CHAT_MAX_CHARACTERS);
  assert.deepEqual(await readChatJson(request(JSON.stringify({ content }))), { content });
  await assert.rejects(readChatJson(request("a".repeat(8193))), RangeError);
  await assert.rejects(readChatJson(request("{")), SyntaxError);
});

test("legacy unread allowance caps old messages and tracked messages are counted independently", () => {
  assert.equal(combineUnread(2, 50, 3), 5);
  assert.equal(combineUnread(2, 1, 3), 4);
  assert.equal(combineUnread(2, 0, 0), 0);
  assert.equal(combineUnread(0, 50, 1), 1);
});

test("client IP only accepts a single IP in an explicitly configured header", () => {
  const headers = new Headers({ "x-forwarded-for": "192.0.2.1", "x-client-ip": "2001:db8::1" });
  assert.equal(clientIpFromTrustedHeader(headers, undefined), null);
  assert.equal(clientIpFromTrustedHeader(headers, "x-client-ip"), "2001:db8::1");
  assert.equal(clientIpFromTrustedHeader(headers, "invalid header"), null);
  headers.set("x-client-ip", "192.0.2.1, 192.0.2.2");
  assert.equal(clientIpFromTrustedHeader(headers, "x-client-ip"), null);
});

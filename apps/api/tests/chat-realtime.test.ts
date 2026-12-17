import assert from "node:assert/strict";
import { createServer, type Server as HttpServer } from "node:http";
import test from "node:test";
import { io as createClient } from "socket.io-client";
import type { AddressInfo } from "node:net";
import { createToken } from "../src/auth";
import { setupChatRealtime } from "../src/chat-realtime";
import { prisma } from "../src/db";

function listen(server: HttpServer): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });
}

function connect(url: string, auth: Record<string, unknown>) {
  return createClient(url, { auth, transports: ["websocket"], forceNew: true, reconnection: false });
}

test("Socket.IO rejects missing and invalid handshake tokens", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "realtime-test-secret";
  const httpServer = createServer();
  const io = setupChatRealtime(httpServer);
  const port = await listen(httpServer);
  const url = `http://127.0.0.1:${port}`;

  const missing = connect(url, {});
  await new Promise<void>((resolve) => missing.on("connect_error", () => resolve()));
  missing.close();

  const invalid = connect(url, { token: "invalid-token" });
  await new Promise<void>((resolve) => invalid.on("connect_error", () => resolve()));
  invalid.close();

  io.close();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
});

test("Socket.IO enforces membership and session rooms", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "realtime-test-secret";
  const participantFind = prisma.sessionParticipant.findUnique.bind(prisma.sessionParticipant);
  const messageCreate = prisma.chatMessage.create.bind(prisma.chatMessage);

  (prisma.sessionParticipant as unknown as { findUnique: (args: unknown) => Promise<unknown> }).findUnique =
    async (args: unknown) => {
      const where = (args as { where: { sessionId_userId: { sessionId: string; userId: string } } }).where.sessionId_userId;
      return ((where.userId === "member-1" && ["session-1", "session-2"].includes(where.sessionId))
        || (where.userId === "member-2" && where.sessionId === "session-1"))
        ? { id: "participant" }
        : null;
    };
  (prisma.chatMessage as unknown as { create: (args: unknown) => Promise<unknown> }).create =
    async (args: unknown) => {
      const data = (args as { data: { sessionId: string; senderId: string; message: string } }).data;
      return {
        id: "message-1",
        sessionId: data.sessionId,
        senderId: data.senderId,
        message: data.message,
        sentAt: new Date("2026-10-01T00:00:00.000Z"),
        sender: { id: data.senderId, name: "Member" }
      };
    };

  const httpServer = createServer();
  const io = setupChatRealtime(httpServer);
  const port = await listen(httpServer);
  const url = `http://127.0.0.1:${port}`;
  const member1 = connect(url, { token: createToken("member-1") });
  const member2 = connect(url, { token: createToken("member-2") });
  const session2Member = connect(url, { token: createToken("member-1") });
  const outsider = connect(url, { token: createToken("outsider") });
  await Promise.all([member1, member2, session2Member, outsider].map((socket) => new Promise<void>((resolve) => socket.on("connect", () => resolve()))));

  const join = (socket: ReturnType<typeof connect>, sessionId: string) =>
    new Promise<{ ok?: boolean; error?: string }>((resolve) => socket.emit("join-session", sessionId, resolve));
  assert.equal((await join(outsider, "session-1")).ok, false);
  assert.equal((await join(member1, "session-1")).ok, true);
  assert.equal((await join(member2, "session-1")).ok, true);
  assert.equal((await join(session2Member, "session-2")).ok, true);

  const received: unknown[] = [];
  const session2Received: unknown[] = [];
  member2.on("chat-message", (message) => received.push(message));
  session2Member.on("chat-message", (message) => session2Received.push(message));
  const ack = await new Promise<{ ok?: boolean; data?: unknown }>((resolve) =>
    member1.emit("chat-send", { sessionId: "session-1", message: "Halo!" }, resolve)
  );
  assert.equal(ack.ok, true);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(received.length, 1);
  assert.equal(session2Received.length, 0);
  assert.deepEqual(received[0], {
    id: "message-1",
    sessionId: "session-1",
    senderId: "member-1",
    message: "Halo!",
    sentAt: "2026-10-01T00:00:00.000Z",
    sender: { id: "member-1", name: "Member" }
  });

  member1.close();
  member2.close();
  session2Member.close();
  outsider.close();
  io.close();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  (prisma.sessionParticipant as unknown as { findUnique: unknown }).findUnique = participantFind;
  (prisma.chatMessage as unknown as { create: unknown }).create = messageCreate;
  if (previousSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = previousSecret;
});

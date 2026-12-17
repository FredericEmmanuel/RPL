import type { Server as HttpServer } from "node:http";
import type { ChatMessage } from "@studybuddy/shared";
import { Server, type Socket } from "socket.io";
import { verifyToken } from "./auth";
import { chatService } from "./chat-runtime";
import { prisma } from "./db";
import { ServiceError } from "./services/errors";

export const sessionRoom = (sessionId: string) => `session:${sessionId}`;

let realtimeServer: Server | undefined;

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "");
}

function socketOrigins(): string[] {
  const origins = (process.env.WEB_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);
  origins.push("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174");
  return [...new Set(origins)];
}

function isLocalOrigin(origin: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

export function toChatMessage(message: {
  id: string;
  sessionId: string;
  senderId: string;
  message: string;
  sentAt: Date;
  sender: { id: string; name: string };
}): ChatMessage {
  return {
    id: message.id,
    sessionId: message.sessionId,
    senderId: message.senderId,
    message: message.message,
    sentAt: message.sentAt.toISOString(),
    sender: message.sender
  };
}

export function broadcastChatMessage(message: Parameters<typeof toChatMessage>[0]): void {
  realtimeServer?.to(sessionRoom(message.sessionId)).emit("chat-message", toChatMessage(message));
}

export function setupChatRealtime(httpServer: HttpServer): Server {
  const origins = socketOrigins();
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || origins.includes(normalizeOrigin(origin)) || isLocalOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Origin not allowed"));
      },
      credentials: true
    }
  });
  realtimeServer = io;

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string" || !token) {
      next(new Error("Silakan masuk untuk melanjutkan."));
      return;
    }
    try {
      socket.data.userId = verifyToken(token);
      next();
    } catch {
      next(new Error("Sesi masuk tidak valid atau kedaluwarsa."));
    }
  });

  io.on("connection", (socket: Socket) => {
    socket.on("join-session", async (sessionId: unknown, acknowledge?: (result: unknown) => void) => {
      const ack = typeof acknowledge === "function" ? acknowledge : () => undefined;
      if (typeof sessionId !== "string" || !sessionId) {
        ack({ ok: false, error: "Sesi tidak valid." });
        return;
      }
      const participant = await prisma.sessionParticipant.findUnique({
        where: { sessionId_userId: { sessionId, userId: socket.data.userId as string } }
      });
      if (!participant) {
        ack({ ok: false, error: "Hanya anggota sesi yang dapat bergabung ke obrolan." });
        return;
      }
      for (const room of socket.rooms) {
        if (room !== socket.id && room.startsWith("session:")) await socket.leave(room);
      }
      await socket.join(sessionRoom(sessionId));
      ack({ ok: true });
    });

    socket.on("chat-send", async (payload: unknown, acknowledge?: (result: unknown) => void) => {
      const ack = typeof acknowledge === "function" ? acknowledge : () => undefined;
      if (typeof payload !== "object" || payload === null || !("sessionId" in payload) || !("message" in payload)) {
        ack({ ok: false, error: "Data pesan tidak valid." });
        return;
      }
      const { sessionId, message } = payload as { sessionId?: unknown; message?: unknown };
      if (typeof sessionId !== "string") {
        ack({ ok: false, error: "Sesi tidak valid." });
        return;
      }
      try {
        const sent = await chatService.send(sessionId, socket.data.userId as string, message);
        broadcastChatMessage(sent);
        ack({ ok: true, data: toChatMessage(sent) });
      } catch (error) {
        ack({
          ok: false,
          error: error instanceof ServiceError ? error.message : "Pesan tidak dapat dikirim."
        });
      }
    });
  });

  return io;
}

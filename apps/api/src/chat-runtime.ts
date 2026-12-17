import { prisma } from "./db";
import { createChatService } from "./services/chat.service";

export const chatService = createChatService(
  (sessionId, userId) =>
    prisma.sessionParticipant.findUnique({
      where: { sessionId_userId: { sessionId, userId } }
    }),
  (data) =>
    prisma.chatMessage.create({
      data,
      include: { sender: { select: { id: true, name: true } } }
    }),
  async (sessionId) => {
    const messages = await prisma.chatMessage.findMany({
      where: { sessionId },
      include: { sender: { select: { id: true, name: true } } },
      orderBy: { sentAt: "asc" },
      take: 200
    });
    return messages;
  }
);

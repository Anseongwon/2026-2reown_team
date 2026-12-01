import "server-only";

import {
  MongoServerError,
  ObjectId,
  type Filter,
  type WithId,
} from "mongodb";
import { connection } from "next/server";
import { connectToDatabase } from "./dbconnect";
import { formatRelativeTime } from "./products";
import { normalizeEmail } from "./auth-users";

export type ChatCategory = "거래" | "동네" | "문의";

type ChatParticipant = {
  userId: string;
  name: string;
};

type ChatRoomDocument = {
  participants: ChatParticipant[];
  participantKey: string;
  subject: string;
  category: ChatCategory;
  purpose?: "admin-inquiry";
  createdAt: Date;
  updatedAt: Date;
  lastMessage: string;
  lastMessageAt: Date | null;
  unreadBy: Record<string, number>;
};

type ChatMessageDocument = {
  roomId: ObjectId;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: Date;
};

export type ChatRoomSummary = {
  id: string;
  peerName: string;
  subject: string;
  category: ChatCategory;
  lastMessage: string;
  time: string;
  unreadCount: number;
};

export type ChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  time: string;
};

export type AdminChatRoom = {
  id: string;
  participants: ChatParticipant[];
  subject: string;
  category: ChatCategory;
  purpose?: "admin-inquiry";
  lastMessage: string;
  createdAt: Date;
  updatedAt: Date;
};

export type AdminChatMessage = {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: Date;
};

function toAdminChatRoom(
  room: WithId<ChatRoomDocument>,
): AdminChatRoom {
  return {
    id: room._id.toString(),
    participants: room.participants,
    subject: room.subject,
    category: room.category,
    purpose: room.purpose,
    lastMessage: room.lastMessage,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

const adminInquiryRoomFilter = {
  purpose: "admin-inquiry",
} satisfies Filter<ChatRoomDocument>;

const adminChatRoomFilter = {
  purpose: { $ne: "admin-inquiry" },
} satisfies Filter<ChatRoomDocument>;

function toChatRoom(
  room: WithId<ChatRoomDocument>,
  currentUserId: string,
): ChatRoomSummary {
  const peer = room.participants.find(
    (participant) => participant.userId !== currentUserId,
  );

  return {
    id: room._id.toString(),
    peerName: peer?.name ?? "reown 이웃",
    subject: room.subject,
    category: room.category,
    lastMessage: room.lastMessage,
    time: room.lastMessageAt
      ? formatRelativeTime(room.lastMessageAt)
      : "새 대화",
    unreadCount: room.unreadBy?.[currentUserId] ?? 0,
  };
}

function toChatMessage(message: WithId<ChatMessageDocument>): ChatMessage {
  return {
    id: message._id.toString(),
    senderId: message.senderId,
    senderName: message.senderName,
    content: message.content,
    time: formatRelativeTime(message.createdAt),
  };
}

function toAdminChatMessage(
  message: WithId<ChatMessageDocument>,
): AdminChatMessage {
  return {
    id: message._id.toString(),
    senderId: message.senderId,
    senderName: message.senderName,
    content: message.content,
    createdAt: message.createdAt,
  };
}

export async function listAdminInquiryRooms(): Promise<AdminChatRoom[]> {
  await connection();
  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  await rooms.createIndex(
    { category: 1, updatedAt: -1 },
    { name: "category_updated_at_desc" },
  );
  const documents = await rooms
    .find(adminInquiryRoomFilter)
    .sort({ updatedAt: -1, _id: -1 })
    .toArray();

  return documents.map(toAdminChatRoom);
}

export async function getAdminInquiryMessages(
  roomId: string,
): Promise<
  | { room: AdminChatRoom; messages: AdminChatMessage[] }
  | null
> {
  if (!ObjectId.isValid(roomId)) {
    return null;
  }

  await connection();
  const { db } = await connectToDatabase();
  const room = await db.collection<ChatRoomDocument>("chat_rooms").findOne({
    _id: new ObjectId(roomId),
    ...adminInquiryRoomFilter,
  });
  if (!room) {
    return null;
  }

  const documents = await db
    .collection<ChatMessageDocument>("chat_messages")
    .find({ roomId: room._id })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();

  return {
    room: toAdminChatRoom({ ...room, _id: room._id }),
    messages: documents.map(toAdminChatMessage),
  };
}

export async function listAdminChatRooms(): Promise<AdminChatRoom[]> {
  await connection();
  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  await rooms.createIndex(
    { updatedAt: -1 },
    { name: "updated_at_desc" },
  );
  const documents = await rooms
    .find(adminChatRoomFilter)
    .sort({ updatedAt: -1, _id: -1 })
    .toArray();

  return documents.map(toAdminChatRoom);
}

export async function getAdminChatMessages(
  roomId: string,
): Promise<
  | { room: AdminChatRoom; messages: AdminChatMessage[] }
  | null
> {
  if (!ObjectId.isValid(roomId)) {
    return null;
  }

  await connection();
  const { db } = await connectToDatabase();
  const room = await db.collection<ChatRoomDocument>("chat_rooms").findOne({
    _id: new ObjectId(roomId),
    ...adminChatRoomFilter,
  });
  if (!room) {
    return null;
  }

  const documents = await db
    .collection<ChatMessageDocument>("chat_messages")
    .find({ roomId: room._id })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();

  return {
    room: toAdminChatRoom({ ...room, _id: room._id }),
    messages: documents.map(toAdminChatMessage),
  };
}

export async function listChatRooms(
  currentUserId: string,
): Promise<ChatRoomSummary[]> {
  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  await rooms.createIndex({ "participants.userId": 1, updatedAt: -1 });

  const documents = await rooms
    .find({ "participants.userId": currentUserId })
    .sort({ updatedAt: -1 })
    .toArray();

  return documents.map((room) => toChatRoom(room, currentUserId));
}

export async function startChatRoom(input: {
  currentUserId: string;
  currentUserName: string;
  recipientEmail: string;
  subject: string;
  category: ChatCategory;
}): Promise<
  | { room: ChatRoomSummary; created: boolean }
  | { error: "recipient-not-found" | "cannot-chat-with-self" }
> {
  const { db } = await connectToDatabase();
  const users = db.collection<{ name: string; email: string }>("users");
  const recipient = await users.findOne({
    email: normalizeEmail(input.recipientEmail),
  });

  if (!recipient) {
    return { error: "recipient-not-found" };
  }

  return createChatRoom(input, {
    userId: recipient._id.toString(),
    name: recipient.name,
  });
}

export async function startAdminInquiryRoom(input: {
  currentUserId: string;
  currentUserName: string;
}): Promise<
  | { room: ChatRoomSummary; created: boolean }
  | { error: "admin-not-found" | "cannot-chat-with-self" }
> {
  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  const existing = await rooms.findOne({
    "participants.userId": input.currentUserId,
    category: "문의",
    purpose: "admin-inquiry",
  });
  if (existing) {
    return {
      room: toChatRoom(existing, input.currentUserId),
      created: false,
    };
  }

  const admins = await db
    .collection<{ name: string; role?: string; status?: string }>("users")
    .find({
      role: "admin",
      $or: [{ status: "active" }, { status: { $exists: false } }],
    })
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
  const admin = admins.find(
    (candidate) => candidate._id.toString() !== input.currentUserId,
  );
  if (!admin) {
    return { error: "admin-not-found" };
  }

  const result = await createChatRoom(
    {
      currentUserId: input.currentUserId,
      currentUserName: input.currentUserName,
      subject: "관리자 문의",
      category: "문의",
      purpose: "admin-inquiry",
    },
    { userId: admin._id.toString(), name: admin.name },
  );
  if ("room" in result) {
    return result;
  }
  if (result.error === "cannot-chat-with-self") {
    return { error: "cannot-chat-with-self" };
  }
  return { error: "admin-not-found" };
}

export async function startChatRoomWithUser(input: {
  currentUserId: string;
  currentUserName: string;
  recipientUserId: string;
  subject: string;
  category: ChatCategory;
}): Promise<
  | { room: ChatRoomSummary; created: boolean }
  | { error: "recipient-not-found" | "cannot-chat-with-self" }
> {
  if (!ObjectId.isValid(input.recipientUserId)) {
    return { error: "recipient-not-found" };
  }

  const { db } = await connectToDatabase();
  const recipient = await db
    .collection<{ name: string; email: string }>("users")
    .findOne({ _id: new ObjectId(input.recipientUserId) });

  if (!recipient) {
    return { error: "recipient-not-found" };
  }

  return createChatRoom(input, {
    userId: recipient._id.toString(),
    name: recipient.name,
  });
}

async function createChatRoom(
  input: {
    currentUserId: string;
    currentUserName: string;
    subject: string;
    category: ChatCategory;
    purpose?: "admin-inquiry";
  },
  recipient: { userId: string; name: string },
): Promise<
  | { room: ChatRoomSummary; created: boolean }
  | { error: "recipient-not-found" | "cannot-chat-with-self" }
> {
  if (recipient.userId === input.currentUserId) {
    return { error: "cannot-chat-with-self" };
  }

  const { db } = await connectToDatabase();
  const participants: ChatParticipant[] = [
    { userId: input.currentUserId, name: input.currentUserName },
    { userId: recipient.userId, name: recipient.name },
  ];
  const participantKeyParts = [
    ...participants.map((participant) => participant.userId).sort(),
    input.category.toLocaleLowerCase(),
    input.subject.toLocaleLowerCase(),
  ];
  if (input.purpose) {
    participantKeyParts.push(input.purpose);
  }
  const participantKey = participantKeyParts.join(":");
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  await rooms.createIndex({ participantKey: 1 }, { unique: true });

  const existing = await rooms.findOne({ participantKey });
  if (existing) {
    return {
      room: toChatRoom(existing, input.currentUserId),
      created: false,
    };
  }

  const now = new Date();
  const room: ChatRoomDocument = {
    participants,
    participantKey,
    subject: input.subject,
    category: input.category,
    ...(input.purpose ? { purpose: input.purpose } : {}),
    createdAt: now,
    updatedAt: now,
    lastMessage: "대화를 시작해 보세요.",
    lastMessageAt: null,
    unreadBy: {},
  };

  try {
    const result = await rooms.insertOne(room);
    return {
      room: toChatRoom({ ...room, _id: result.insertedId }, input.currentUserId),
      created: true,
    };
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== 11000) {
      throw error;
    }

    const concurrentRoom = await rooms.findOne({ participantKey });
    if (!concurrentRoom) {
      throw error;
    }

    return {
      room: toChatRoom(concurrentRoom, input.currentUserId),
      created: false,
    };
  }
}

export async function listChatMessages(
  roomId: string,
  currentUserId: string,
): Promise<{ room: ChatRoomSummary; messages: ChatMessage[] } | null> {
  if (!ObjectId.isValid(roomId)) {
    return null;
  }

  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  const room = await rooms.findOne({
    _id: new ObjectId(roomId),
    "participants.userId": currentUserId,
  });

  if (!room) {
    return null;
  }

  const messages = db.collection<ChatMessageDocument>("chat_messages");
  await messages.createIndex({ roomId: 1, createdAt: 1 });
  const documents = await messages
    .find({ roomId: room._id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .toArray();

  await rooms.updateOne(
    { _id: room._id },
    { $set: { [`unreadBy.${currentUserId}`]: 0 } },
  );

  return {
    room: toChatRoom(
      { ...room, unreadBy: { ...room.unreadBy, [currentUserId]: 0 } },
      currentUserId,
    ),
    messages: documents.reverse().map(toChatMessage),
  };
}

export async function sendChatMessage(input: {
  roomId: string;
  currentUserId: string;
  content: string;
}): Promise<ChatMessage | null> {
  if (!ObjectId.isValid(input.roomId)) {
    return null;
  }

  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  const roomId = new ObjectId(input.roomId);
  const room = await rooms.findOne({
    _id: roomId,
    "participants.userId": input.currentUserId,
  });

  if (!room) {
    return null;
  }

  const sender = room.participants.find(
    (participant) => participant.userId === input.currentUserId,
  );
  if (!sender) {
    return null;
  }

  const createdAt = new Date();
  const message: ChatMessageDocument = {
    roomId,
    senderId: input.currentUserId,
    senderName: sender.name,
    content: input.content,
    createdAt,
  };
  const messages = db.collection<ChatMessageDocument>("chat_messages");
  await messages.createIndex({ roomId: 1, createdAt: 1 });
  const result = await messages.insertOne(message);

  const unreadIncrements = Object.fromEntries(
    room.participants
      .filter((participant) => participant.userId !== input.currentUserId)
      .map((participant) => [`unreadBy.${participant.userId}`, 1]),
  );
  await rooms.updateOne(
    { _id: roomId },
    {
      $set: {
        lastMessage: input.content,
        lastMessageAt: createdAt,
        updatedAt: createdAt,
      },
      $inc: unreadIncrements,
    },
  );

  return toChatMessage({ ...message, _id: result.insertedId });
}

export async function getUserAdminInquiryThread(
  currentUserId: string,
): Promise<{ room: ChatRoomSummary; messages: ChatMessage[] } | null> {
  const { db } = await connectToDatabase();
  const room = await db.collection<ChatRoomDocument>("chat_rooms").findOne({
    "participants.userId": currentUserId,
    category: "문의",
    purpose: "admin-inquiry",
  });
  if (!room) {
    return null;
  }

  const messages = db.collection<ChatMessageDocument>("chat_messages");
  await messages.createIndex({ roomId: 1, createdAt: 1 });
  const documents = await messages
    .find({ roomId: room._id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .toArray();

  return {
    room: toChatRoom(room, currentUserId),
    messages: documents.reverse().map(toChatMessage),
  };
}

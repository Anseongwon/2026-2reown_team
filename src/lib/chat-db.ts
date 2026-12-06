import "server-only";

import {
  MongoServerError,
  ObjectId,
  type Filter,
  type Db,
  type WithId,
} from "mongodb";
import { connection } from "next/server";
import { connectToDatabase } from "./dbconnect";
import { formatRelativeTime } from "./products";
import { normalizeEmail } from "./auth-users";
import { isObjectIdString } from "./object-id";
import { isBlocked } from "./user-blocks";
import { isChatText } from "./chat-input";
import { notifyChat } from "./chat-events";
import { combineUnread } from "./chat-unread";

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
  productId?: string;
  productTitle?: string;
  productLocation?: string;
  tradeConfirmedBy?: string[];
  tradeCompletedAt?: Date;
  reviewedBy?: string[];
  createdAt: Date;
  updatedAt: Date;
  lastMessage: string;
  lastMessageAt: Date | null;
  lastMessageId?: ObjectId;
  unreadBy: Record<string, number>;
};

type ChatMessageDocument = {
  roomId: ObjectId;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: Date;
  readAt?: Date | null;
};

export type ChatRoomSummary = {
  id: string;
  peerName: string;
  subject: string;
  category: ChatCategory;
  productId: string | null;
  productTitle: string | null;
  tradeConfirmations: number;
  tradeConfirmedByMe: boolean;
  tradeCompletedAt: string | null;
  reviewedByMe: boolean;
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
  readAt?: string | null;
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

const indexPromises = new Map<string, Promise<unknown>>();

function ensureChatIndex(key: string, create: () => Promise<unknown>) {
  let index = indexPromises.get(key);
  if (!index) {
    index = create().catch((error) => {
      indexPromises.delete(key);
      throw error;
    });
    indexPromises.set(key, index);
  }
  return index;
}

async function unreadByRoom(db: Db, rooms: WithId<ChatRoomDocument>[], userId: string) {
  const counts = new Map<string, number>();
  if (!rooms.length) return counts;
  const messages = db.collection<ChatMessageDocument>("chat_messages");
  await ensureChatIndex("message-unread", () => messages.createIndex({ roomId: 1, readAt: 1, senderId: 1 }));
  const legacyRooms = rooms.filter((room) => (room.unreadBy?.[userId] ?? 0) > 0).map(({ _id }) => _id);
  const rows = await messages.aggregate<{ _id: ObjectId; legacy: number; tracked: number }>([
    { $match: { senderId: { $ne: userId }, $or: [
      { roomId: { $in: rooms.map(({ _id }) => _id) }, readAt: { $type: 10 } },
      ...(legacyRooms.length ? [{ roomId: { $in: legacyRooms }, readAt: { $exists: false } }] : []),
    ] } },
    { $group: {
      _id: "$roomId",
      legacy: { $sum: { $cond: [{ $eq: [{ $type: "$readAt" }, "missing"] }, 1, 0] } },
      tracked: { $sum: { $cond: [{ $eq: [{ $type: "$readAt" }, "null"] }, 1, 0] } },
    } },
  ]).toArray();
  const baselines = new Map(rooms.map((room) => [room._id.toHexString(), room.unreadBy?.[userId] ?? 0]));
  for (const row of rows) {
    const id = row._id.toHexString();
    counts.set(id, combineUnread(baselines.get(id) ?? 0, row.legacy, row.tracked));
  }
  return counts;
}

async function summarizeRoom(db: Db, room: WithId<ChatRoomDocument>, userId: string) {
  const counts = await unreadByRoom(db, [room], userId);
  return toChatRoom(room, userId, counts.get(room._id.toHexString()) ?? 0);
}

async function refreshRoomPreview(db: Db, message: WithId<ChatMessageDocument>) {
  const newer = { $gt: [message._id, { $ifNull: ["$lastMessageId", null] }] };
  try {
    await db.collection<ChatRoomDocument>("chat_rooms").updateOne({ _id: message.roomId }, [{
      $set: {
        lastMessage: { $cond: [newer, { $literal: message.content }, "$lastMessage"] },
        lastMessageAt: { $cond: [newer, message.createdAt, "$lastMessageAt"] },
        lastMessageId: { $cond: [newer, message._id, "$lastMessageId"] },
        updatedAt: { $max: ["$updatedAt", message.createdAt] },
      },
    }]);
  } catch {
    // A later history read can retry this derived write without resending the message.
    console.error("Could not refresh chat room summary");
  }
}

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
  unreadCount = 0,
): ChatRoomSummary {
  const peer = room.participants.find(
    (participant) => participant.userId !== currentUserId,
  );

  return {
    id: room._id.toString(),
    peerName: peer?.name ?? "reown 이웃",
    subject: room.subject,
    category: room.category,
    productId: room.productId ?? null,
    productTitle: room.productTitle ?? null,
    tradeConfirmations: room.tradeConfirmedBy?.length ?? 0,
    tradeConfirmedByMe: room.tradeConfirmedBy?.includes(currentUserId) ?? false,
    tradeCompletedAt: room.tradeCompletedAt?.toISOString() ?? null,
    reviewedByMe: room.reviewedBy?.includes(currentUserId) ?? false,
    lastMessage: room.lastMessage,
    time: room.lastMessageAt
      ? formatRelativeTime(room.lastMessageAt)
      : "새 대화",
    unreadCount,
  };
}

function toChatMessage(message: WithId<ChatMessageDocument>): ChatMessage {
  return {
    id: message._id.toString(),
    senderId: message.senderId,
    senderName: message.senderName,
    content: message.content,
    time: formatRelativeTime(message.createdAt),
    readAt: message.readAt?.toISOString() ?? null,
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
  await ensureChatIndex("admin-inquiry", () => rooms.createIndex(
    { category: 1, updatedAt: -1 },
    { name: "category_updated_at_desc" },
  ));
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
  await ensureChatIndex("admin-rooms", () => rooms.createIndex(
    { updatedAt: -1 },
    { name: "updated_at_desc" },
  ));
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
  await ensureChatIndex("participant-rooms", () => rooms.createIndex({ "participants.userId": 1, updatedAt: -1 }));

  const documents = await rooms
    .find({ "participants.userId": currentUserId })
    .sort({ updatedAt: -1, _id: -1 })
    .limit(100)
    .toArray();

  const counts = await unreadByRoom(db, documents, currentUserId);
  return documents.map((room) => toChatRoom(room, currentUserId, counts.get(room._id.toHexString()) ?? 0));
}

export async function startChatRoom(input: {
  currentUserId: string;
  currentUserName: string;
  recipientEmail: string;
  subject: string;
  category: ChatCategory;
}): Promise<
  | { room: ChatRoomSummary; created: boolean }
  | {
      error:
        | "recipient-not-found"
        | "cannot-chat-with-self"
        | "different-product";
    }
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
      room: await summarizeRoom(db, existing, input.currentUserId),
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
  productId?: string;
  productTitle?: string;
  productLocation?: string;
}): Promise<
  | { room: ChatRoomSummary; created: boolean }
  | {
      error:
        | "recipient-not-found"
        | "cannot-chat-with-self"
        | "different-product";
    }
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
    productId?: string;
    productTitle?: string;
    productLocation?: string;
  },
  recipient: { userId: string; name: string },
): Promise<
  | { room: ChatRoomSummary; created: boolean }
  | {
      error:
        | "recipient-not-found"
        | "cannot-chat-with-self"
        | "different-product";
    }
> {
  if (recipient.userId === input.currentUserId) {
    return { error: "cannot-chat-with-self" };
  }

  const { db } = await connectToDatabase();
  const participants: ChatParticipant[] = [
    { userId: input.currentUserId, name: input.currentUserName },
    { userId: recipient.userId, name: recipient.name },
  ];
  if (await isBlocked(db, input.currentUserId, recipient.userId)) {
    return { error: "recipient-not-found" };
  }
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  if (input.productId) {
    if (!isObjectIdString(input.productId)) return { error: "recipient-not-found" };
    const existingProductRoom = await rooms.findOne({
      productId: input.productId,
      "participants.userId": { $all: [input.currentUserId, recipient.userId] },
    });
    if (existingProductRoom) return { room: await summarizeRoom(db, existingProductRoom, input.currentUserId), created: false };
    const product = await db.collection<{ status?: string; sellerId?: string; deletedAt?: Date | null }>("products").findOne({
      _id: new ObjectId(input.productId), deletedAt: null, sellerId: recipient.userId,
      $or: [{ status: { $in: ["selling", "reserved"] } }, { status: { $exists: false } }],
    }, { projection: { _id: 1 } });
    if (!product) return { error: "different-product" };
  }
  const participantKeyParts = [
    ...participants.map((participant) => participant.userId).sort(),
    input.category.toLocaleLowerCase(),
    input.subject.toLocaleLowerCase(),
  ];
  if (input.purpose) {
    participantKeyParts.push(input.purpose);
  }
  const participantKey = input.productId
    ? `product:${input.productId}:${participants.map(({ userId }) => userId).sort().join(":")}`
    : participantKeyParts.join(":");
  await ensureChatIndex("unique-room", () => rooms.createIndex({ participantKey: 1 }, { unique: true }));

  const existing = await rooms.findOne({ participantKey });
  if (existing) {
    if (
      input.productId &&
      existing.productId &&
      existing.productId !== input.productId
    ) {
      return { error: "different-product" };
    }
    if (input.productId && !existing.productId) {
      await rooms.updateOne(
        { _id: existing._id, productId: { $exists: false } },
        {
          $set: {
            productId: input.productId,
            productTitle: input.productTitle,
            productLocation: input.productLocation,
          },
        },
      );
      const linkedRoom = await rooms.findOne({ _id: existing._id });
      if (!linkedRoom || linkedRoom.productId !== input.productId) {
        return { error: "different-product" };
      }
      return {
        room: await summarizeRoom(db, linkedRoom, input.currentUserId),
        created: false,
      };
    }
    return {
      room: await summarizeRoom(db, existing, input.currentUserId),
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
    ...(input.productId
      ? {
          productId: input.productId,
          productTitle: input.productTitle,
          productLocation: input.productLocation,
        }
      : {}),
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
    if (
      input.productId &&
      concurrentRoom.productId &&
      concurrentRoom.productId !== input.productId
    ) {
      return { error: "different-product" };
    }
    if (input.productId && !concurrentRoom.productId) {
      await rooms.updateOne(
        { _id: concurrentRoom._id, productId: { $exists: false } },
        {
          $set: {
            productId: input.productId,
            productTitle: input.productTitle,
            productLocation: input.productLocation,
          },
        },
      );
      const linkedRoom = await rooms.findOne({ _id: concurrentRoom._id });
      if (!linkedRoom || linkedRoom.productId !== input.productId) {
        return { error: "different-product" };
      }
      return {
        room: await summarizeRoom(db, linkedRoom, input.currentUserId),
        created: false,
      };
    }

    return {
      room: await summarizeRoom(db, concurrentRoom, input.currentUserId),
      created: false,
    };
  }
}

export type TradeConfirmationError =
  | "invalid-room"
  | "room-not-found"
  | "not-product-chat"
  | "product-not-found"
  | "seller-not-in-room"
  | "product-already-traded";

type TradeProductDocument = {
  sellerId?: string;
  status?: "selling" | "sold";
  buyerId?: string;
  tradeRoomId?: ObjectId;
  tradeCompletedAt?: Date;
};

export async function confirmProductTrade(
  roomId: string,
  currentUserId: string,
): Promise<
  | { room: ChatRoomSummary; completed: boolean }
  | { error: TradeConfirmationError }
> {
  if (!ObjectId.isValid(roomId)) {
    return { error: "invalid-room" };
  }

  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  const roomObjectId = new ObjectId(roomId);
  const room = await rooms.findOne({
    _id: roomObjectId,
    "participants.userId": currentUserId,
  });
  if (!room) {
    return { error: "room-not-found" };
  }
  if (!room.productId || !ObjectId.isValid(room.productId)) {
    return { error: "not-product-chat" };
  }

  const products = db.collection<TradeProductDocument>("products");
  const productObjectId = new ObjectId(room.productId);
  const product = await products.findOne({ _id: productObjectId });
  if (!product) {
    return { error: "product-not-found" };
  }

  const participantIds = room.participants.map(
    (participant) => participant.userId,
  );
  if (
    participantIds.length !== 2 ||
    !product.sellerId ||
    !participantIds.includes(product.sellerId)
  ) {
    return { error: "seller-not-in-room" };
  }

  if (room.tradeCompletedAt) {
    return {
      room: await summarizeRoom(db, room, currentUserId),
      completed: true,
    };
  }

  await rooms.updateOne(
    {
      _id: roomObjectId,
      productId: room.productId,
      tradeCompletedAt: { $exists: false },
      "participants.userId": currentUserId,
    },
    { $addToSet: { tradeConfirmedBy: currentUserId } },
  );
  const confirmedRoom = await rooms.findOne({ _id: roomObjectId });
  if (!confirmedRoom) {
    return { error: "room-not-found" };
  }

  const allConfirmed = participantIds.every((participantId) =>
    confirmedRoom.tradeConfirmedBy?.includes(participantId),
  );
  if (!allConfirmed) {
    return {
      room: await summarizeRoom(db, confirmedRoom, currentUserId),
      completed: false,
    };
  }

  const buyerId = participantIds.find(
    (participantId) => participantId !== product.sellerId,
  );
  if (!buyerId) {
    return { error: "seller-not-in-room" };
  }

  const completedAt = new Date();
  const productResult = await products.updateOne(
    {
      _id: productObjectId,
      sellerId: product.sellerId,
      $or: [
        { tradeRoomId: { $exists: false } },
        { tradeRoomId: roomObjectId },
      ],
    },
    {
      $set: {
        status: "sold",
        buyerId,
        tradeRoomId: roomObjectId,
        tradeCompletedAt: completedAt,
      },
    },
  );
  if (productResult.matchedCount === 0) {
    return { error: "product-already-traded" };
  }

  await rooms.updateOne(
    { _id: roomObjectId, tradeCompletedAt: { $exists: false } },
    { $set: { tradeCompletedAt: completedAt } },
  );
  const completedRoom = await rooms.findOne({ _id: roomObjectId });
  if (!completedRoom) {
    return { error: "room-not-found" };
  }

  return {
    room: await summarizeRoom(db, completedRoom, currentUserId),
    completed: Boolean(completedRoom.tradeCompletedAt),
  };
}

export async function listChatMessages(
  roomId: string,
  currentUserId: string,
  beforeId: string | null = null,
  limit = 50,
): Promise<{ room: ChatRoomSummary; messages: ChatMessage[]; nextCursor: string | null } | null> {
  if (!isObjectIdString(roomId) || !isObjectIdString(currentUserId) || (beforeId !== null && !isObjectIdString(beforeId))) {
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
  await ensureChatIndex("message-cursor", () => messages.createIndex({ roomId: 1, _id: -1 }));
  const documents = await messages
    .find({ roomId: room._id, ...(beforeId ? { _id: { $lt: new ObjectId(beforeId) } } : {}) })
    .sort({ _id: -1 })
    .limit(limit + 1)
    .toArray();
  const page = documents.slice(0, limit);
  const latest = beforeId === null ? page[0] : undefined;
  if (latest && (!room.lastMessageId || latest._id.toHexString() > room.lastMessageId.toHexString())) {
    await refreshRoomPreview(db, latest);
    room.lastMessage = latest.content;
    room.lastMessageAt = latest.createdAt;
  }

  return {
    room: await summarizeRoom(db, room, currentUserId),
    nextCursor: documents.length > limit ? page.at(-1)?._id.toHexString() ?? null : null,
    messages: page.reverse().map(toChatMessage),
  };
}

export async function markChatMessagesRead(roomId: string, userId: string, throughId: string) {
  if (!isObjectIdString(roomId) || !isObjectIdString(userId) || !isObjectIdString(throughId)) return null;
  const { db } = await connectToDatabase();
  const rooms = db.collection<ChatRoomDocument>("chat_rooms");
  const room = await rooms.findOne({ _id: new ObjectId(roomId), "participants.userId": userId });
  if (!room || !await chatProductExists(db, room.productId)) return null;
  const messages = db.collection<ChatMessageDocument>("chat_messages");
  const boundary = new ObjectId(throughId);
  const anchor = await messages.findOne({ _id: boundary, roomId: room._id }, { projection: { createdAt: 1 } });
  if (!anchor) return null;
  const peers = room.participants.map(({ userId }) => userId).filter((id) => id !== userId);
  const result = await messages.updateMany({
    roomId: room._id, _id: { $lte: boundary }, senderId: { $in: peers }, readAt: null,
  }, { $set: { readAt: new Date() } });
  const { unreadCount: unread } = await summarizeRoom(db, room, userId);
  if (result.modifiedCount) notifyChat(peers, roomId);
  return { updated: result.modifiedCount, unread };
}

async function chatProductExists(db: Awaited<ReturnType<typeof connectToDatabase>>["db"], productId?: string) {
  if (!productId) return true;
  if (!isObjectIdString(productId)) return false;
  return Boolean(await db.collection("products").findOne(
    { _id: new ObjectId(productId), deletedAt: null }, { projection: { _id: 1 } },
  ));
}

export async function sendChatMessage(input: {
  roomId: string;
  currentUserId: string;
  content: string;
}): Promise<ChatMessage | null> {
  if (!isObjectIdString(input.roomId) || !isObjectIdString(input.currentUserId) || !isChatText(input.content)) {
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
  if (!await chatProductExists(db, room.productId)) return null;
  const peers = room.participants.filter(({ userId }) => userId !== input.currentUserId);
  for (const peer of peers) {
    if (!isObjectIdString(peer.userId) || await isBlocked(db, input.currentUserId, peer.userId)) return null;
  }

  const createdAt = new Date();
  const message: ChatMessageDocument = {
    roomId,
    senderId: input.currentUserId,
    senderName: sender.name,
    content: input.content,
    createdAt,
    readAt: null,
  };
  const messages = db.collection<ChatMessageDocument>("chat_messages");
  const result = await messages.insertOne(message);

  const saved = { ...message, _id: result.insertedId };
  await refreshRoomPreview(db, saved);
  notifyChat(room.participants.map(({ userId }) => userId), input.roomId);

  return toChatMessage(saved);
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
  await ensureChatIndex("message-created", () => messages.createIndex({ roomId: 1, createdAt: 1 }));
  const documents = await messages
    .find({ roomId: room._id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .toArray();

  return {
    room: await summarizeRoom(db, room, currentUserId),
    messages: documents.reverse().map(toChatMessage),
  };
}

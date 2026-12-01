import "server-only";

import { MongoServerError, ObjectId, type WithId } from "mongodb";
import { connection } from "next/server";
import { connectToDatabase } from "./dbconnect";

const BASE_TEMPERATURE = 36.5;

type ReviewDocument = {
  roomId: ObjectId;
  productId: ObjectId;
  reviewerId: string;
  reviewerName: string;
  recipientId: string;
  recipientName: string;
  productTitle: string;
  location: string;
  rating: number;
  text: string;
  temperatureDelta: number;
  createdAt: Date;
};

type ReviewRoomDocument = {
  participants: { userId: string; name: string }[];
  productId?: string;
  productTitle?: string;
  productLocation?: string;
  tradeCompletedAt?: Date;
  reviewedBy?: string[];
};

export type MannerProfile = {
  temperature: number;
  reviewCount: number;
  averageRating: number | null;
};

export type UserReview = {
  id: string;
  name: string;
  rating: number;
  date: string;
  location: string;
  product: string;
  text: string;
};

export type AdminReview = {
  id: string;
  reviewerName: string;
  recipientName: string;
  rating: number;
  productTitle: string;
  location: string;
  text: string;
  createdAt: string;
};

function temperatureDelta(rating: number): number {
  switch (rating) {
    case 5:
      return 1;
    case 4:
      return 0.5;
    case 2:
      return -0.5;
    case 1:
      return -1;
    default:
      return 0;
  }
}

function toUserReview(
  review: WithId<ReviewDocument>,
  name: string,
): UserReview {
  return {
    id: review._id.toString(),
    name,
    rating: review.rating,
    date: review.createdAt.toISOString(),
    location: review.location,
    product: review.productTitle,
    text: review.text,
  };
}

export async function getMannerProfile(userId: string): Promise<MannerProfile> {
  await connection();
  const { db } = await connectToDatabase();
  const reviews = db.collection<ReviewDocument>("reviews");
  await reviews.createIndex(
    { recipientId: 1, createdAt: -1 },
    { name: "recipient_reviews_created_at_desc" },
  );
  const [summary] = await reviews
    .aggregate<{
      delta: number;
      reviewCount: number;
      averageRating: number;
    }>([
      { $match: { recipientId: userId } },
      {
        $group: {
          _id: null,
          delta: { $sum: "$temperatureDelta" },
          reviewCount: { $sum: 1 },
          averageRating: { $avg: "$rating" },
        },
      },
    ])
    .toArray();

  const rawTemperature = BASE_TEMPERATURE + (summary?.delta ?? 0);
  return {
    temperature: Math.round(Math.min(99, Math.max(0, rawTemperature)) * 10) / 10,
    reviewCount: summary?.reviewCount ?? 0,
    averageRating: summary ? Math.round(summary.averageRating * 10) / 10 : null,
  };
}

export async function listUserReviews(userId: string): Promise<{
  received: UserReview[];
  written: UserReview[];
}> {
  await connection();
  const { db } = await connectToDatabase();
  const reviews = db.collection<ReviewDocument>("reviews");
  await Promise.all([
    reviews.createIndex(
      { recipientId: 1, createdAt: -1 },
      { name: "recipient_reviews_created_at_desc" },
    ),
    reviews.createIndex(
      { reviewerId: 1, createdAt: -1 },
      { name: "reviewer_reviews_created_at_desc" },
    ),
  ]);
  const [received, written] = await Promise.all([
    reviews.find({ recipientId: userId }).sort({ createdAt: -1 }).toArray(),
    reviews.find({ reviewerId: userId }).sort({ createdAt: -1 }).toArray(),
  ]);

  return {
    received: received.map((review) => toUserReview(review, review.reviewerName)),
    written: written.map((review) => toUserReview(review, review.recipientName)),
  };
}

export async function listAdminReviews(): Promise<AdminReview[]> {
  await connection();
  const { db } = await connectToDatabase();
  const reviews = db.collection<ReviewDocument>("reviews");
  await reviews.createIndex(
    { createdAt: -1 },
    { name: "reviews_created_at_desc" },
  );
  const documents = await reviews
    .find({})
    .sort({ createdAt: -1, _id: -1 })
    .limit(300)
    .toArray();

  return documents.map((review) => ({
    id: review._id.toString(),
    reviewerName: review.reviewerName,
    recipientName: review.recipientName,
    rating: review.rating,
    productTitle: review.productTitle,
    location: review.location,
    text: review.text,
    createdAt: review.createdAt.toISOString(),
  }));
}

export type DeleteAdminReviewError = "invalid-id" | "not-found";

export async function deleteAdminReview(
  id: string,
): Promise<{ success: true } | { error: DeleteAdminReviewError }> {
  if (!ObjectId.isValid(id)) {
    return { error: "invalid-id" };
  }

  await connection();
  const { db } = await connectToDatabase();
  const reviews = db.collection<ReviewDocument>("reviews");
  const reviewId = new ObjectId(id);
  const review = await reviews.findOne({ _id: reviewId });
  if (!review) {
    return { error: "not-found" };
  }

  const result = await reviews.deleteOne({ _id: reviewId });
  if (result.deletedCount === 0) {
    return { error: "not-found" };
  }

  await db.collection<ReviewRoomDocument>("chat_rooms").updateOne(
    { _id: review.roomId },
    { $pull: { reviewedBy: review.reviewerId } },
  );

  return { success: true };
}

export type SubmitReviewError =
  | "invalid-room"
  | "room-not-found"
  | "trade-not-complete"
  | "already-reviewed";

export async function submitTradeReview(input: {
  roomId: string;
  reviewerId: string;
  rating: number;
  text: string;
}): Promise<
  | { success: true; mannerProfile: MannerProfile }
  | { error: SubmitReviewError }
> {
  if (!ObjectId.isValid(input.roomId)) {
    return { error: "invalid-room" };
  }

  await connection();
  const { db } = await connectToDatabase();
  const rooms = db.collection<ReviewRoomDocument>("chat_rooms");
  const roomObjectId = new ObjectId(input.roomId);
  const room = await rooms.findOne({
    _id: roomObjectId,
    "participants.userId": input.reviewerId,
  });
  if (!room) {
    return { error: "room-not-found" };
  }
  if (
    !room.productId ||
    !ObjectId.isValid(room.productId) ||
    !room.tradeCompletedAt
  ) {
    return { error: "trade-not-complete" };
  }

  const reviewer = room.participants.find(
    (participant) => participant.userId === input.reviewerId,
  );
  const recipient = room.participants.find(
    (participant) => participant.userId !== input.reviewerId,
  );
  if (!reviewer || !recipient) {
    return { error: "room-not-found" };
  }

  const reviews = db.collection<ReviewDocument>("reviews");
  await Promise.all([
    reviews.createIndex(
      { roomId: 1, reviewerId: 1 },
      { unique: true, name: "one_review_per_trade_and_reviewer" },
    ),
    reviews.createIndex(
      { recipientId: 1, createdAt: -1 },
      { name: "recipient_reviews_created_at_desc" },
    ),
  ]);

  const review: ReviewDocument = {
    roomId: roomObjectId,
    productId: new ObjectId(room.productId),
    reviewerId: reviewer.userId,
    reviewerName: reviewer.name,
    recipientId: recipient.userId,
    recipientName: recipient.name,
    productTitle: room.productTitle || room.productId,
    location: room.productLocation || "",
    rating: input.rating,
    text: input.text,
    temperatureDelta: temperatureDelta(input.rating),
    createdAt: new Date(),
  };

  try {
    await reviews.insertOne(review);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      await rooms.updateOne(
        { _id: roomObjectId },
        { $addToSet: { reviewedBy: reviewer.userId } },
      );
      return { error: "already-reviewed" };
    }
    throw error;
  }

  await rooms.updateOne(
    { _id: roomObjectId },
    { $addToSet: { reviewedBy: reviewer.userId } },
  );

  return {
    success: true,
    mannerProfile: await getMannerProfile(recipient.userId),
  };
}

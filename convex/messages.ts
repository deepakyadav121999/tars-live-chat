import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const listMessages = query({
  args: {
    conversationId: v.id("conversations"),
    clientClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const clerkId = identity?.subject ?? args.clientClerkId;
    if (!clerkId) return [];

    const me = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
      .first();
    if (!me) return [];

    const isParticipant = await ctx.db
      .query("participants")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();
    if (!isParticipant) return [];

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_conversation_createdAt", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .order("asc")
      .collect();

    const senders = new Map<
      string,
      { name: string; imageUrl: string } | null
    >();

    const enriched = [];
    for (const msg of messages) {
      const key = msg.senderId as string;
      if (!senders.has(key)) {
        const sender = await ctx.db.get(msg.senderId);
        senders.set(
          key,
          sender ? { name: sender.name, imageUrl: sender.imageUrl } : null,
        );
      }
      const sender = senders.get(key);
      enriched.push({
        _id: msg._id,
        body: msg.body,
        createdAt: msg.createdAt,
        deleted: msg.deleted,
        sender: sender
          ? {
              name: sender.name,
              imageUrl: sender.imageUrl,
            }
          : null,
      });
    }

    return enriched;
  },
});

export const sendMessage = mutation({
  args: {
    conversationId: v.id("conversations"),
    body: v.string(),
    currentUserClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const clerkId = identity?.subject ?? args.currentUserClerkId;
    if (!clerkId) {
      throw new Error("Not authenticated");
    }

    const me = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
      .first();
    if (!me) {
      throw new Error("Current user profile not found");
    }

    const now = Date.now();

    const messageId = await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      senderId: me._id,
      body: args.body,
      createdAt: now,
      deleted: false,
    });

    // Update lastReadAt for the sender's participant row so unread counts are correct.
    const participant = await ctx.db
      .query("participants")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();

    if (participant) {
      await ctx.db.patch(participant._id, { lastReadAt: now });
    }

    return messageId;
  },
});

export const markConversationRead = mutation({
  args: {
    conversationId: v.id("conversations"),
    currentUserClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const clerkId = identity?.subject ?? args.currentUserClerkId;
    if (!clerkId) {
      throw new Error("Not authenticated");
    }

    const me = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
      .first();
    if (!me) {
      throw new Error("Current user profile not found");
    }

    const participant = await ctx.db
      .query("participants")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();

    if (participant) {
      await ctx.db.patch(participant._id, { lastReadAt: Date.now() });
    }
  },
});


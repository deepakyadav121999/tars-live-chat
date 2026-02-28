import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const ensureDirectConversation = mutation({
  args: {
    otherUserId: v.id("users"),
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

    // Find an existing conversation where both participants are present.
    const myParticipantDocs = await ctx.db
      .query("participants")
      .withIndex("by_user", (q) => q.eq("userId", me._id))
      .collect();

    for (const p of myParticipantDocs) {
      const others = await ctx.db
        .query("participants")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", p.conversationId),
        )
        .collect();

      const hasOther = others.some((o) => o.userId === args.otherUserId);
      const count = others.length;

      if (hasOther && count === 2) {
        return p.conversationId;
      }
    }

    // No existing direct conversation, create one.
    const conversationId = await ctx.db.insert("conversations", {
      isGroup: false,
      name: undefined,
      createdAt: Date.now(),
    });

    await ctx.db.insert("participants", {
      conversationId,
      userId: me._id,
      lastReadAt: Date.now(),
    });

    await ctx.db.insert("participants", {
      conversationId,
      userId: args.otherUserId,
      lastReadAt: undefined,
    });

    return conversationId;
  },
});

export const listConversations = query({
  args: {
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

    const myParticipants = await ctx.db
      .query("participants")
      .withIndex("by_user", (q) => q.eq("userId", me._id))
      .collect();

    const result = [];

    for (const p of myParticipants) {
      const conversation = await ctx.db.get(p.conversationId);
      if (!conversation) continue;

      const participants = await ctx.db
        .query("participants")
        .withIndex("by_conversation", (q) =>
          q.eq("conversationId", p.conversationId),
        )
        .collect();

      const others = participants.filter((part) => part.userId !== me._id);
      const otherUsers = await Promise.all(
        others.map((o) => ctx.db.get(o.userId)),
      );

      const lastMessage = await ctx.db
        .query("messages")
        .withIndex("by_conversation_createdAt", (q) =>
          q.eq("conversationId", p.conversationId),
        )
        .order("desc")
        .first();

      const unreadCount = await ctx.db
        .query("messages")
        .withIndex("by_conversation_createdAt", (q) =>
          q.eq("conversationId", p.conversationId),
        )
        .filter((q) =>
          q.gt(q.field("createdAt"), p.lastReadAt ?? 0),
        )
        .collect()
        .then((msgs) => msgs.length);

      result.push({
        _id: conversation._id,
        isGroup: conversation.isGroup,
        name: conversation.name,
        createdAt: conversation.createdAt,
        otherUsers: otherUsers.filter(Boolean).map((u) => ({
          _id: u!._id,
          name: u!.name,
          imageUrl: u!.imageUrl,
        })),
        lastMessage: lastMessage
          ? {
              body: lastMessage.body,
              createdAt: lastMessage.createdAt,
            }
          : null,
        unreadCount,
      });
    }

    // Newest conversations first.
    result.sort((a, b) => b.createdAt - a.createdAt);
    return result;
  },
});


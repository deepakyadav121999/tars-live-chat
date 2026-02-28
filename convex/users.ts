import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const syncCurrentUser = mutation({
  args: {
    clerkId: v.optional(v.string()),
    name: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let clerkId: string;
    let name: string;
    let imageUrl: string;
    let email: string | undefined;

    const identity = await ctx.auth.getUserIdentity();
    if (identity) {
      clerkId = identity.subject;
      name =
        identity.name ??
        identity.nickname ??
        identity.givenName ??
        identity.familyName ??
        identity.email ??
        "Anonymous";
      imageUrl = identity.pictureUrl ?? "";
      email = identity.email;
    } else if (args.clerkId && args.name) {
      clerkId = args.clerkId;
      name = args.name;
      imageUrl = args.imageUrl ?? "";
      email = args.email;
    } else {
      return null;
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", clerkId))
      .first();

    const now = Date.now();
    const fields = {
      clerkId,
      name,
      imageUrl,
      email,
      lastSeen: now,
    };

    if (existing) {
      await ctx.db.patch(existing._id, fields);
      return existing._id;
    }

    const id = await ctx.db.insert("users", fields);
    return id;
  },
});

const DEMO_CLERK_ID = "__demo__";

export const listOtherUsers = query({
  args: {
    clientClerkId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const clerkId = identity?.subject ?? args.clientClerkId;

    const users = await ctx.db.query("users").collect();
    return users
      .filter((u) => u.clerkId !== clerkId && u.clerkId !== DEMO_CLERK_ID)
      .map((u) => ({
        _id: u._id,
        name: u.name,
        imageUrl: u.imageUrl,
        email: u.email,
        lastSeen: u.lastSeen,
      }));
  },
});

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
      .first();

    if (!user) return null;

    return {
      _id: user._id,
      name: user.name,
      imageUrl: user.imageUrl,
      email: user.email,
      lastSeen: user.lastSeen,
    };
  },
});


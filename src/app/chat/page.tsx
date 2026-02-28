"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  SignedIn,
  SignedOut,
  useUser,
  UserButton,
  SignOutButton,
} from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

type ConversationSummary = NonNullable<
  ReturnType<typeof useQuery<typeof api.conversations.listConversations>>
>[number];

/** Convex Id can be string or { id: string } - normalize to string for keys/state */
function getId(id: unknown): string | null {
  if (typeof id === "string") return id;
  if (id && typeof id === "object" && "id" in id && typeof (id as { id: unknown }).id === "string") {
    return (id as { id: string }).id;
  }
  return null;
}

export default function ChatPage() {
  return (
    <main className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50">
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white/80 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="flex flex-col">
          <span className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Tars
          </span>
          <span className="text-lg font-semibold">Live Chat</span>
        </div>
        <SignedIn>
          <div className="flex items-center gap-3">
            <UserSummary />
            <UserButton
              appearance={{
                elements: {
                  userButtonAvatarBox: "w-8 h-8",
                },
              }}
            />
            <SignOutButton>
              <button className="rounded-full border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
                Sign out
              </button>
            </SignOutButton>
          </div>
        </SignedIn>
      </header>

      <SignedOut>
        <section className="flex flex-1 flex-col items-center justify-center px-4">
          <div className="max-w-md text-center">
            <h1 className="mb-3 text-2xl font-semibold">Sign in to chat</h1>
            <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
              You need to be signed in to access the chat. Go back to the home
              page and sign in with Clerk.
            </p>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-50 shadow-sm hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Go to home
            </Link>
          </div>
        </section>
      </SignedOut>

      <SignedIn>
        <ChatShellWithAuth />
      </SignedIn>
    </main>
  );
}

function ChatShellWithAuth() {
  const { isLoading: isConvexLoading } = useConvexAuth();

  if (isConvexLoading) {
    return (
      <section className="flex flex-1 flex-col items-center justify-center px-4">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Connecting…
        </p>
      </section>
    );
  }

  return <ChatShell />;
}

function ChatShell() {
  const { user } = useUser();
  const syncUser = useMutation(api.users.syncCurrentUser);

  const clerkUser = user
    ? {
        clerkId: user.id,
        name: user.fullName ?? user.username ?? user.firstName ?? user.emailAddresses[0]?.emailAddress ?? "User",
        imageUrl: user.imageUrl ?? "",
        email: user.primaryEmailAddress?.emailAddress,
      }
    : null;

  useEffect(() => {
    if (clerkUser) {
      void syncUser(clerkUser);
    }
  }, [syncUser, clerkUser?.clerkId]);

  // Retry sync every 3s for 15s so both users see each other
  useEffect(() => {
    if (!clerkUser) return;
    const interval = setInterval(() => void syncUser(clerkUser), 3000);
    const stop = setTimeout(() => clearInterval(interval), 15000);
    return () => {
      clearInterval(interval);
      clearTimeout(stop);
    };
  }, [syncUser, clerkUser?.clerkId]);

  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [userSearch, setUserSearch] = useState("");

  const otherUsers = useQuery(
    api.users.listOtherUsers,
    clerkUser ? { clientClerkId: clerkUser.clerkId } : "skip",
  );
  const conversations = useQuery(
    api.conversations.listConversations,
    clerkUser ? { clientClerkId: clerkUser.clerkId } : "skip",
  );

  const filteredUsers = useMemo(() => {
    if (!otherUsers) return [];
    const term = userSearch.trim().toLowerCase();
    if (!term) return otherUsers;
    return otherUsers.filter((u: (typeof otherUsers)[number]) =>
      u.name.toLowerCase().includes(term),
    );
  }, [otherUsers, userSearch]);

  useEffect(() => {
    if (!selectedConversationId && conversations && conversations.length > 0) {
      setSelectedConversationId(getId(conversations[0]._id) ?? null);
    }
  }, [conversations, selectedConversationId]);

  return (
    <section className="flex flex-1 flex-col px-2 py-3 md:px-4 md:py-4">
      <div className="flex h-full flex-1 gap-3 md:grid md:grid-cols-[minmax(260px,320px)_1fr]">
        <Sidebar
          userSearch={userSearch}
          setUserSearch={setUserSearch}
          users={filteredUsers ?? []}
          conversations={conversations ?? []}
          selectedConversationId={selectedConversationId}
          onSelectConversation={setSelectedConversationId}
          onRetrySync={clerkUser ? () => void syncUser(clerkUser) : undefined}
          currentUserClerkId={clerkUser?.clerkId}
        />
        <ChatArea
          selectedConversationId={selectedConversationId}
          currentUserClerkId={clerkUser?.clerkId}
        />
      </div>
    </section>
  );
}

function Sidebar(props: {
  userSearch: string;
  setUserSearch: (s: string) => void;
  users: Array<{
    _id: any;
    name: string;
    imageUrl: string;
    email?: string | null;
    lastSeen: number;
  }>;
  conversations: ConversationSummary[];
  selectedConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onRetrySync?: () => void;
  currentUserClerkId?: string;
}) {
  const ensureDirectConversation = useMutation(
    api.conversations.ensureDirectConversation,
  );
  const [authError, setAuthError] = useState<string | null>(null);

  async function handleStartConversation(userId: (typeof props.users)[number]["_id"]) {
    setAuthError(null);
    try {
      const conversationId = await ensureDirectConversation({
        otherUserId: userId,
        currentUserClerkId: props.currentUserClerkId,
      });
      props.onSelectConversation(
        typeof conversationId === "string"
          ? conversationId
          : (conversationId as { id?: string })?.id ?? "",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Not authenticated")) {
        setAuthError("Auth not ready. Please wait a moment and try again, or refresh the page.");
      } else {
        setAuthError(msg);
      }
    }
  }

  return (
    <aside className="flex min-h-[260px] flex-col rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 md:min-h-0">
      <div className="mb-3 flex flex-col gap-1">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Conversations
        </h2>
        <input
          value={props.userSearch}
          onChange={(e) => props.setUserSearch(e.target.value)}
          placeholder="Search people..."
          className="h-8 rounded-full border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-0 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        />
      </div>

      <div className="flex-1 overflow-hidden">
        {authError && (
          <p className="mb-2 rounded-lg bg-amber-100 px-2 py-1.5 text-[11px] text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            {authError}
          </p>
        )}
        <div className="mb-2 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
          People
        </div>
        <div className="mb-3 max-h-40 space-y-1 overflow-y-auto pr-1">
          {props.users.length === 0 ? (
            <div className="space-y-2 text-[11px] text-zinc-500 dark:text-zinc-400">
              <p>No other users yet.</p>
              <p className="text-[10px] leading-relaxed">
                Open this app in another browser or incognito, sign up with a
                different email, and go to /chat. Both accounts will see each
                other here and can chat in real time.
              </p>
              {props.onRetrySync && (
                <button
                  onClick={props.onRetrySync}
                  className="mt-2 rounded bg-zinc-200 px-2 py-1 text-[10px] font-medium hover:bg-zinc-300 dark:bg-zinc-700 dark:hover:bg-zinc-600"
                >
                  Sync my profile
                </button>
              )}
            </div>
          ) : (
            props.users.map((u, i) => (
              <button
                key={getId(u._id) ?? `user-${i}`}
                onClick={() => handleStartConversation(u._id)}
                className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Avatar name={u.name} imageUrl={u.imageUrl} size="xs" />
                <span className="truncate">{u.name}</span>
              </button>
            ))
          )}
        </div>

        <div className="mb-1 mt-1 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
          Recent chats
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto pr-1">
          {props.conversations.length === 0 ? (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              No conversations yet. Start one by selecting a person above.
            </p>
          ) : (
            props.conversations.map((c, i) => (
              <ConversationListItem
                key={getId(c._id) ?? `conv-${i}`}
                conversation={c}
                selected={props.selectedConversationId === getId(c._id)}
                onClick={() => props.onSelectConversation(getId(c._id) ?? "")}
              />
            ))
          )}
        </div>
      </div>
    </aside>
  );
}

function ConversationListItem(props: {
  conversation: ConversationSummary;
  selected: boolean;
  onClick: () => void;
}) {
  const other = props.conversation.otherUsers[0];
  const last = props.conversation.lastMessage;

  return (
    <button
      onClick={props.onClick}
      className={`flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-xs ${
        props.selected
          ? "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
          : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
      }`}
    >
      {other && (
        <Avatar
          name={other.name}
          imageUrl={other.imageUrl}
          size="xs"
          inverted={props.selected}
        />
      )}
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-medium">
            {other ? other.name : "Conversation"}
          </span>
          {props.conversation.unreadCount > 0 && (
            <span
              className={`inline-flex min-w-[18px] justify-center rounded-full px-1 text-[10px] font-semibold ${
                props.selected
                  ? "bg-zinc-50 text-zinc-900"
                  : "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900"
              }`}
            >
              {props.conversation.unreadCount}
            </span>
          )}
        </div>
        {last && (
          <span
            className={`truncate text-[11px] ${
              props.selected
                ? "text-zinc-100/90 dark:text-zinc-800"
                : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            {last.body}
          </span>
        )}
      </div>
    </button>
  );
}

function ChatArea(props: {
  selectedConversationId: string | null;
  currentUserClerkId?: string;
}) {
  const markRead = useMutation(api.messages.markConversationRead);

  const convId = props.selectedConversationId;

  const messages = useQuery(
    api.messages.listMessages,
    convId && props.currentUserClerkId
      ? {
          conversationId: convId,
          clientClerkId: props.currentUserClerkId,
        }
      : "skip",
  );

  useEffect(() => {
    if (convId && props.currentUserClerkId) {
      void markRead({
        conversationId: convId,
        currentUserClerkId: props.currentUserClerkId,
      });
    }
  }, [convId, props.currentUserClerkId, markRead]);

  const [input, setInput] = useState("");
  const sendMessage = useMutation(api.messages.sendMessage);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!convId || !props.currentUserClerkId) return;
    const body = input.trim();
    if (!body) return;
    setInput("");
    await sendMessage({
      conversationId: convId,
      body,
      currentUserClerkId: props.currentUserClerkId,
    });
  }

  return (
    <section className="flex min-h-[320px] flex-1 flex-col rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900 md:min-h-0">
      <div className="border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <p className="text-sm font-medium">
          {props.selectedConversationId
            ? "Conversation"
            : "Select a conversation"}
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Messages update in real time for both sides.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3">
        {!props.selectedConversationId ? (
          <div className="flex h-full items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
            Choose a person or conversation from the sidebar to start chatting.
          </div>
        ) : !messages ? (
          <div className="flex h-full items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
            Loading messages…
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
            No messages yet. Say hello!
          </div>
        ) : (
          <div className="space-y-2">
            {messages.map((msg: (typeof messages)[number], i) => (
              <div
                key={getId(msg._id) ?? `msg-${i}`}
                className="flex flex-col gap-0.5 rounded-xl bg-zinc-100 px-3 py-2 text-xs text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {msg.sender && (
                      <Avatar
                        name={msg.sender.name}
                        imageUrl={msg.sender.imageUrl}
                        size="xxs"
                      />
                    )}
                    <span className="font-medium">
                      {msg.sender ? msg.sender.name : "Unknown"}
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                    {formatTimestamp(msg.createdAt)}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-xs">
                  {msg.deleted ? <em>This message was deleted</em> : msg.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-zinc-200 px-3 py-2 dark:border-zinc-800"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            props.selectedConversationId
              ? "Type a message…"
              : "Select a conversation to start"
          }
          disabled={!props.selectedConversationId}
          className="flex-1 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        />
        <button
          type="submit"
          disabled={!props.selectedConversationId || !input.trim()}
          className="rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-50 shadow-sm hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Send
        </button>
      </form>
    </section>
  );
}

function Avatar(props: {
  name: string;
  imageUrl?: string;
  size?: "xxs" | "xs";
  inverted?: boolean;
}) {
  const sizeClasses =
    props.size === "xxs"
      ? "h-5 w-5 text-[9px]"
      : "h-7 w-7 text-[11px]";

  const bg = props.inverted
    ? "bg-zinc-50 text-zinc-900"
    : "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-100";

  const initials = props.name
    .split(" ")
    .map((n) => n.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (props.imageUrl) {
    return (
      <span
        className={`inline-flex items-center justify-center overflow-hidden rounded-full ${sizeClasses}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={props.imageUrl}
          alt={props.name}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full ${sizeClasses} ${bg}`}
    >
      {initials}
    </span>
  );
}

function UserSummary() {
  const { user } = useUser();

  if (!user) return null;

  return (
    <div className="flex items-center gap-2 rounded-full bg-zinc-100 px-3 py-1.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
      <Avatar
        name={user.fullName ?? user.username ?? "You"}
        imageUrl={user.imageUrl}
        size="xs"
      />
      <div className="flex flex-col leading-tight">
        <span className="font-medium">
          {user.fullName ?? user.username ?? "You"}
        </span>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          Signed in • ready to chat
        </span>
      </div>
    </div>
  );
}

function formatTimestamp(ts: number) {
  const date = new Date(ts);
  const now = new Date();

  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const sameYear = date.getFullYear() === now.getFullYear();

  const time = date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  if (isToday) {
    return time;
  }

  const dayMonth = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });

  if (sameYear) {
    return `${dayMonth}, ${time}`;
  }

  return `${dayMonth} ${date.getFullYear()}, ${time}`;
}


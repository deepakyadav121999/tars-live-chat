import Link from "next/link";
import {
  SignedIn,
  SignedOut,
  SignInButton,
  UserButton,
  SignOutButton,
} from "@clerk/nextjs";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-zinc-50 font-sans text-zinc-900 dark:bg-black dark:text-zinc-50">
      <header className="flex items-center justify-between border-b border-zinc-200 bg-white/80 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/80">
        <div className="flex flex-col">
          <span className="text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Tars
          </span>
          <span className="text-lg font-semibold">Live Chat</span>
        </div>
        <div className="flex items-center gap-3">
          <SignedOut>
            <SignInButton mode="modal">
              <button className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-50 shadow-sm hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200">
                Sign in to start chatting
              </button>
            </SignInButton>
          </SignedOut>
          <SignedIn>
            <UserButton afterSignOutUrl="/" />
            <SignOutButton>
              <button className="rounded-full border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800">
                Sign out
              </button>
            </SignOutButton>
          </SignedIn>
        </div>
      </header>
      <section className="flex flex-1 flex-col items-center justify-center px-4">
        <SignedOut>
          <div className="max-w-md text-center">
            <h1 className="mb-3 text-2xl font-semibold">
              Welcome to Tars Live Chat
            </h1>
            <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
              Sign in with email or social login to start real-time conversations
              with other users. Your profile will be synced to Convex so others
              can discover you.
            </p>
            <SignInButton mode="modal">
              <button className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-50 shadow-sm hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200">
                Sign in or create an account
              </button>
            </SignInButton>
          </div>
        </SignedOut>
        <SignedIn>
          <div className="max-w-xl text-center">
            <h1 className="mb-2 text-2xl font-semibold">
              You&apos;re signed in 🎉
            </h1>
            <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
              Next up, you&apos;ll get a real-time chat interface where you can
              find other users, open conversations, and send messages powered by
              Convex.
            </p>
            <Link
              href="/chat"
              className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-zinc-50 shadow-sm hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Go to chat
            </Link>
          </div>
        </SignedIn>
      </section>
    </main>
  );
}

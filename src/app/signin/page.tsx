import { signInWithGoogle } from "../actions";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm space-y-4 p-8 text-center">
        <h1 className="text-xl font-semibold">Priorities</h1>
        <p className="text-sm text-muted">A private app. Only the owner&apos;s Google account can sign in.</p>
        {error && <p className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">That account isn&apos;t allowed here.</p>}
        <form action={signInWithGoogle}>
          <button className="btn-primary w-full">Continue with Google</button>
        </form>
      </div>
    </div>
  );
}

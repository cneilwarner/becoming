import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/** Local development without Google credentials. Never active in production. */
export const devBypass =
  process.env.AUTH_DEV_BYPASS === "true" && process.env.NODE_ENV !== "production";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  pages: { signIn: "/signin" },
  session: { strategy: "jwt" },
  callbacks: {
    // Single-user app: only the owner's Google account may sign in.
    signIn({ profile }) {
      const allowed = process.env.ALLOWED_EMAIL?.toLowerCase().trim();
      return !!allowed && profile?.email?.toLowerCase() === allowed && profile?.email_verified === true;
    },
    authorized({ auth }) {
      return devBypass || !!auth?.user;
    },
  },
});

export async function requireOwner() {
  if (devBypass) return;
  const session = await auth();
  if (!session?.user) throw new Error("Not signed in");
}

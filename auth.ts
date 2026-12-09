import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db, schema } from "@/lib/db";
import { isAdminEmail } from "@/lib/admin";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt" },
  trustHost: true,
  pages: { signIn: "/signup" },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.email) {
        const email = user.email.toLowerCase();
        let row = (await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1))[0];
        if (!row) {
          const id = randomUUID();
          await db.insert(schema.users).values({ id, email, name: user.name ?? null, role: isAdminEmail(email) ? "admin" : "user" });
          row = (await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1))[0];
        }
        token.uid = row.id;
      }
      return token;
    },
    session({ session, token }) {
      (session.user as { id?: string }).id = token.uid as string;
      return session;
    },
  },
});

import NextAuth from "next-auth";
import { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { sessionMaxAge } from "./lib/auth-session-policy";
import { consumeBudget, trustedClientIp } from "./lib/request-limits";
import {
  findAuthUserAccessById,
  findAuthUserByEmail,
  normalizeEmail,
} from "./lib/auth-users";
import {
  clearLoginFailures,
  getLoginLockout,
  recordFailedLogin,
} from "./lib/login-rate-limit";

class LoginRateLimitError extends CredentialsSignin {
  code = "ratelimited";
}

// Precomputed for a random throwaway value, with the same cost as signup.
const dummyPasswordHash = "$2b$12$KffkU3M0vms/XabjjKgocuko.kA93d/P8iKxzMRrncEblxoTNYwhC";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: sessionMaxAge,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.sub = user.id;
        token.role = user.role;
        token.accountStatus = user.accountStatus;
        token.sessionStartedAt = Math.floor(Date.now() / 1000);
        return token;
      }

      if (token.sub) {
        const startedAt = typeof token.sessionStartedAt === "number" ? token.sessionStartedAt : token.iat;
        if (!startedAt || Math.floor(Date.now() / 1000) >= startedAt + sessionMaxAge) {
          return null;
        }
        token.sessionStartedAt = startedAt;
        const account = await findAuthUserAccessById(token.sub);
        if (!account || account.accountStatus !== "active") {
          token.sub = undefined;
          token.role = "user";
          token.accountStatus = account?.accountStatus ?? "deleted";
          return token;
        }

        token.role = account.role;
        token.accountStatus = account.accountStatus;
        token.name = account.name;
      }
      return token;
    },
    session({ session, token }) {
      if (typeof token.sessionStartedAt === "number") {
        session.expires = new Date((token.sessionStartedAt + sessionMaxAge) * 1000).toISOString() as typeof session.expires;
      }
      if (session.user) {
        const accountStatus =
          token.accountStatus === "suspended" ||
          token.accountStatus === "deleted"
            ? token.accountStatus
            : token.sub
              ? "active"
              : "deleted";
        session.user.id = accountStatus === "active" ? (token.sub ?? "") : "";
        session.user.role =
          accountStatus === "active" && token.role === "admin"
            ? "admin"
            : "user";
        session.user.accountStatus = accountStatus;
      }
      return session;
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
      },
      async authorize(credentials, request) {
        const email =
          typeof credentials.email === "string"
            ? normalizeEmail(credentials.email)
            : "";
        const password =
          typeof credentials.password === "string" ? credentials.password : "";

        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || Buffer.byteLength(password, "utf8") > 72) {
          return null;
        }

        const ip = trustedClientIp(request);
        if (!(await consumeBudget("login-ip", ip ?? "unattributed", ip ? 30 : 300, 900)).allowed ||
            !(await consumeBudget("login-email", email, 10, 60)).allowed) {
          throw new LoginRateLimitError();
        }
        if ((await getLoginLockout(email)).blocked) {
          throw new LoginRateLimitError();
        }

        const user = await findAuthUserByEmail(email);
        const matches = await compare(password, user?.passwordHash || dummyPasswordHash);
        if (!user || !matches) {
          const failure = await recordFailedLogin(email);
          if (failure.blocked) {
            throw new LoginRateLimitError();
          }
          return null;
        }

        if (user.accountStatus !== "active") {
          return null;
        }

        if (!(await clearLoginFailures(email))) {
          throw new LoginRateLimitError();
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          accountStatus: user.accountStatus,
        };
      },
    }),
  ],
});

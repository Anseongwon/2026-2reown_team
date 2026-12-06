import NextAuth from "next-auth";
import { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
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

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) {
        token.sub = user.id;
        token.role = user.role;
        token.accountStatus = user.accountStatus;
        return token;
      }

      if (token.sub) {
        const account = await findAuthUserAccessById(token.sub);
        if (!account || account.accountStatus !== "active") {
          token.sub = undefined;
          token.role = "user";
          token.accountStatus = account?.accountStatus ?? "deleted";
          return token;
        }

        token.role = account.role;
        token.accountStatus = account.accountStatus;
      }
      return token;
    },
    session({ session, token }) {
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
      async authorize(credentials) {
        const email =
          typeof credentials.email === "string"
            ? normalizeEmail(credentials.email)
            : "";
        const password =
          typeof credentials.password === "string" ? credentials.password : "";

        if (!email || !password || Buffer.byteLength(password, "utf8") > 72) {
          return null;
        }

        if ((await getLoginLockout(email)).blocked) {
          throw new LoginRateLimitError();
        }

        const user = await findAuthUserByEmail(email);
        if (!user) {
          const failure = await recordFailedLogin(email);
          if (failure.blocked) {
            throw new LoginRateLimitError();
          }
          return null;
        }

        if (!(await compare(password, user.passwordHash))) {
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

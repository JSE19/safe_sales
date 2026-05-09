import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    Credentials({
      name: "Wallet",
      credentials: {
        wallet: { label: "Wallet", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.wallet) return null
        return {
          id: credentials.wallet as string,
          name: `${(credentials.wallet as string).slice(0, 4)}...${(credentials.wallet as string).slice(-4)}`,
          wallet: credentials.wallet as string,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, user }) {
      if (account) {
        token.accessToken = account.access_token
        token.provider = account.provider
        token.wallet = (user as { wallet?: string })?.wallet
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.wallet = token.wallet as string | undefined
      }
      return session
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
  },
  trustHost: true,
})

declare module "next-auth" {
  interface Session {
    user: {
      id?: string
      name?: string | null
      email?: string | null
      image?: string | null
      wallet?: string
    }
  }
}
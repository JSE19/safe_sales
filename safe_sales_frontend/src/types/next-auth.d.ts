import "next-auth"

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

  interface User {
    wallet?: string
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    wallet?: string
  }
}
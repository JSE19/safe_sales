import { NextRequest, NextResponse } from "next/server"
import { signIn } from "@/lib/auth"
import { db, User } from "@/lib/db"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { wallet_address, signature, message } = body

    if (!wallet_address || !signature || !message) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      )
    }

    const existingUser = db.prepare("SELECT * FROM users WHERE wallet_pubkey = ?").get(wallet_address) as User | undefined

    if (!existingUser) {
      const newUser = {
        id: `wallet_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        email: null,
        name: `${wallet_address.slice(0, 6)}...${wallet_address.slice(-4)}`,
        google_id: null,
        wallet_pubkey: wallet_address,
        provider: "wallet",
        created_at: new Date().toISOString(),
      }

      db.prepare(`
        INSERT INTO users (id, email, name, google_id, wallet_pubkey, provider, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(newUser.id, newUser.email, newUser.name, newUser.google_id, newUser.wallet_pubkey, newUser.provider, newUser.created_at)

      await signIn("credentials", {
        wallet: wallet_address,
        redirect: false,
      })
    } else {
      await signIn("credentials", {
        wallet: wallet_address,
        redirect: false,
      })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Wallet auth error:", error)
    return NextResponse.json(
      { error: "Authentication failed" },
      { status: 500 }
    )
  }
}
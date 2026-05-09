import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { createEscrowTransaction, solToLamports } from "@/lib/solana"
import { PublicKey } from "@solana/web3.js"
import { fetchConfigAccount } from "@/lib/solana"

function generateOfferId(): string {
  const array = new Uint8Array(32)
  crypto.getRandomValues(array)
  return Array.from(array)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { sellerWallet, title, description, imageUrl, amount, durationHours } = body

    if (!sellerWallet || !title || !amount) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      )
    }

    const seller = new PublicKey(sellerWallet)
    const offerIdHex = generateOfferId()
    const offerIdBuffer = Buffer.from(offerIdHex, "hex")
    const lamports = solToLamports(amount)
    const expiresAt = Math.floor(Date.now() / 1000) + (durationHours || 72) * 3600

    const { transaction, escrowPDA, vaultPDA } = await createEscrowTransaction(
      seller,
      offerIdBuffer,
      lamports,
      expiresAt
    )

    db.prepare(`
      INSERT INTO escrows (offer_id, title, description, image_url, seller_id, escrow_pda, vault_pda, amount, expires_at, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', datetime('now'))
    `).run(
      offerIdHex,
      title,
      description || null,
      imageUrl || null,
      sellerWallet,
      escrowPDA.toBase58(),
      vaultPDA.toBase58(),
      lamports,
      expiresAt
    )

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
    const shareUrl = `${appUrl}/l/${offerIdHex}`

    return NextResponse.json({
      offerId: offerIdHex,
      escrowPDA: escrowPDA.toBase58(),
      vaultPDA: vaultPDA.toBase58(),
      transaction: transaction.serialize({ requireAllSignatures: false }).toString("base64"),
      shareUrl,
     blinkUrl: `${appUrl}/api/actions/deposit?offer_id=${offerIdHex}`,
    })
  } catch (error) {
    console.error("Create escrow error:", error)
    return NextResponse.json(
      { error: "Failed to create escrow" },
      { status: 500 }
    )
  }
}
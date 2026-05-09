import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { createReleaseTransaction } from "@/lib/solana"
import { PublicKey } from "@solana/web3.js"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params
    const offerId = resolvedParams.id
    const body = await request.json()
    const { wallet } = body

    if (!wallet) {
      return NextResponse.json({ error: "Wallet required" }, { status: 400 })
    }

    const escrow = db.prepare("SELECT * FROM escrows WHERE offer_id = ?").get(offerId) as any
    
    if (!escrow) {
      return NextResponse.json({ error: "Escrow not found" }, { status: 404 })
    }

    const escrowPDA = new PublicKey(escrow.escrow_pda)
    const seller = new PublicKey(escrow.seller_id)
    const buyer = new PublicKey(wallet)
    const offerIdBuffer = Buffer.from(offerId, "hex")

    const transaction = await createReleaseTransaction(
      buyer,
      escrowPDA,
      seller,
      offerIdBuffer
    )

    return NextResponse.json({
      transaction: transaction.serialize({ requireAllSignatures: false }).toString("base64"),
    })
  } catch (error) {
    console.error("Release error:", error)
    return NextResponse.json({ error: "Release failed" }, { status: 500 })
  }
}
import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { createDepositTransaction, getEscrowPDA, lamportsToSol } from "@/lib/solana"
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
    const buyer = new PublicKey(wallet)
    const offerIdBuffer = Buffer.from(offerId, "hex")

    const transaction = await createDepositTransaction(
      buyer,
      escrowPDA,
      offerIdBuffer,
      escrow.amount
    )

    return NextResponse.json({
      transaction: transaction.serialize({ requireAllSignatures: false }).toString("base64"),
      escrowPDA: escrowPDA.toBase58(),
      vaultPDA: escrow.vault_pda,
      amount: lamportsToSol(escrow.amount),
    })
  } catch (error) {
    console.error("Deposit error:", error)
    return NextResponse.json({ error: "Deposit failed" }, { status: 500 })
  }
}
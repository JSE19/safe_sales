import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { fetchEscrowAccount } from "@/lib/solana"
import { PublicKey } from "@solana/web3.js"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params
    const offerId = resolvedParams.id
    
    const escrow = db.prepare("SELECT * FROM escrows WHERE offer_id = ?").get(offerId) as any
    
    if (!escrow) {
      return NextResponse.json({ error: "Escrow not found" }, { status: 404 })
    }

    const escrowPDA = new PublicKey(escrow.escrow_pda)
    const onChainEscrow = await fetchEscrowAccount(escrowPDA)

    return NextResponse.json({
      seller: onChainEscrow?.seller || escrow.seller_id,
      buyer: onChainEscrow?.buyer || null,
      amount: onChainEscrow?.amount || escrow.amount,
      expiresAt: onChainEscrow?.expiresAt || escrow.expires_at,
      status: onChainEscrow?.status || escrow.status,
      title: escrow.title,
      description: escrow.description || undefined,
      imageUrl: escrow.image_url || undefined,
    })
  } catch (error) {
    console.error("Fetch escrow error:", error)
    return NextResponse.json({ error: "Failed to fetch escrow" }, { status: 500 })
  }
}
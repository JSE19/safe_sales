import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { createDisputeTransaction, fetchEscrowAccount } from "@/lib/solana"
import { PublicKey } from "@solana/web3.js"

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
}

function jsonResponse(data: any, init?: ResponseInit) {
  const headers = new Headers(init?.headers)
  Object.entries(CORS_HEADERS).forEach(([key, value]) => {
    headers.set(key, value)
  })
  return new NextResponse(JSON.stringify(data), {
    ...init,
    headers,
  })
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const offerId = searchParams.get("offer_id")

    if (!offerId) {
      return jsonResponse({ error: "Missing offer_id" }, { status: 400 })
    }

    const escrow = db.prepare("SELECT * FROM escrows WHERE offer_id = ?").get(offerId) as any
    
    if (!escrow) {
      return jsonResponse({ error: "Escrow not found" }, { status: 404 })
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"

    const response = {
      title: "Open Dispute",
      description: `Open a dispute for escrow "${escrow.title}" - ${(escrow.amount / 1_000_000_000).toFixed(4)} SOL locked`,
      icon: `${appUrl}/icon.svg`,
      label: "Open Dispute",
      links: {
        actions: [
          {
            label: "Open Dispute",
            href: `${appUrl}/api/actions/dispute?offer_id=${offerId}`,
            parameters: [],
          },
        ],
      },
    }

    return jsonResponse(response)
  } catch (error) {
    console.error("Action metadata error:", error)
    return jsonResponse({ error: "Failed to get action metadata" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const offerId = searchParams.get("offer_id")

    if (!offerId) {
      return jsonResponse({ error: "Missing offer_id" }, { status: 400 })
    }

    const body = await request.json()
    const { account } = body

    if (!account) {
      return jsonResponse({ error: "Missing account" }, { status: 400 })
    }

    const escrow = db.prepare("SELECT * FROM escrows WHERE offer_id = ?").get(offerId) as any
    
    if (!escrow) {
      return jsonResponse({ error: "Escrow not found" }, { status: 404 })
    }

    const escrowPDA = new PublicKey(escrow.escrow_pda)
    const onChainEscrow = await fetchEscrowAccount(escrowPDA)

    if (!onChainEscrow) {
      return jsonResponse({ error: "Escrow not found on chain" }, { status: 404 })
    }

    if (onChainEscrow.status !== "Funded") {
      return jsonResponse({ error: "Can only dispute funded escrows" }, { status: 400 })
    }

    if (!onChainEscrow.buyer) {
      return jsonResponse({ error: "No buyer set for this escrow" }, { status: 400 })
    }

    if (account !== onChainEscrow.buyer) {
      return jsonResponse({ error: "Only the buyer can open a dispute" }, { status: 403 })
    }

    const buyer = new PublicKey(account)
    const offerIdBuffer = Buffer.from(offerId, "hex")

    const transaction = await createDisputeTransaction(
      buyer,
      escrowPDA,
      offerIdBuffer
    )

    db.prepare("UPDATE escrows SET status = 'disputed' WHERE offer_id = ?").run(offerId)

    return jsonResponse({
      transaction: transaction.serialize({ requireAllSignatures: false }).toString("base64"),
    })
  } catch (error) {
    console.error("Dispute action error:", error)
    return jsonResponse({ error: "Failed to create dispute transaction" }, { status: 500 })
  }
}

export async function OPTIONS() {
  return jsonResponse(null, { status: 204 })
}
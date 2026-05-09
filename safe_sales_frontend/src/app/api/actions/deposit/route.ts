import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { createDepositTransaction, fetchEscrowAccount } from "@/lib/solana"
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
      title: "Deposit Funds to Escrow",
      description: `Deposit ${(escrow.amount / 1_000_000_000).toFixed(4)} SOL to escrow for "${escrow.title}"`,
      icon: `${appUrl}/icon.svg`,
      label: "Deposit SOL",
      links: {
        actions: [
          {
            label: "Deposit Funds",
            href: `${appUrl}/api/actions/deposit?offer_id=${offerId}`,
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

    if (onChainEscrow && onChainEscrow.status === "Funded" && onChainEscrow.buyer) {
      return jsonResponse({ error: "Escrow already funded" }, { status: 400 })
    }

    const buyer = new PublicKey(account)
    const offerIdBuffer = Buffer.from(offerId, "hex")

    const transaction = await createDepositTransaction(
      buyer,
      escrowPDA,
      offerIdBuffer,
      escrow.amount
    )

    return jsonResponse({
      transaction: transaction.serialize({ requireAllSignatures: false }).toString("base64"),
    })
  } catch (error) {
    console.error("Deposit action error:", error)
    return jsonResponse({ error: "Failed to create deposit transaction" }, { status: 500 })
  }
}

export async function OPTIONS() {
  return jsonResponse(null, { status: 204 })
}
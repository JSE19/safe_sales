import { Metadata } from "next"
import { db } from "@/lib/db"
import LinkPageClient from "./LinkPageClient"

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id: offerId } = await params
  const escrow = db.prepare("SELECT * FROM escrows WHERE offer_id = ?").get(offerId) as any
  
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  
  if (!escrow) {
    return {
      title: "Escrow Not Found | SafeSales",
    }
  }

  const amountSol = (escrow.amount / 1_000_000_000).toFixed(4)
  
  return {
    title: `${escrow.title} - ${amountSol} SOL Escrow | SafeSales`,
    description: escrow.description || `Secure escrow for ${escrow.title}. Pay ${amountSol} SOL safely with SafeSales.`,
    icons: [`${appUrl}/icon.svg`],
    openGraph: {
      title: escrow.title,
      description: `Buy for ${amountSol} SOL with secure escrow. Funds protected until you confirm receipt.`,
      images: escrow.image_url ? [escrow.image_url] : [],
    },
    other: {
      "solana-action": `${appUrl}/api/actions/deposit?offer_id=${offerId}`,
    },
  }
}

export default async function Page({ params }: PageProps) {
  const resolvedParams = await params
  return <LinkPageClient offerId={resolvedParams.id} />
}
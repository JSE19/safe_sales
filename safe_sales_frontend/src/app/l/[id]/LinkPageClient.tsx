"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useWallet } from "@solana/wallet-adapter-react"
import { useWalletModal } from "@solana/wallet-adapter-react-ui"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Shield, Copy, Check, Loader2, ExternalLink } from "lucide-react"
import { lamportsToSol } from "@/lib/solana"

interface EscrowData {
  seller: string
  buyer: string | null
  amount: number
  expiresAt: number
  status: string
  title: string
  description?: string
  imageUrl?: string
}

interface LinkPageClientProps {
  offerId: string
}

export default function LinkPageClient({ offerId }: LinkPageClientProps) {
  const router = useRouter()
  const { publicKey } = useWallet()
  const { setVisible } = useWalletModal()
  const [escrow, setEscrow] = useState<EscrowData | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    async function loadEscrow() {
      try {
        const response = await fetch(`/api/escrow/${offerId}`)
        if (response.ok) {
          const data = await response.json()
          setEscrow(data)
        }
      } catch (error) {
        console.error("Failed to load escrow:", error)
      } finally {
        setLoading(false)
      }
    }

    if (offerId) {
      loadEscrow()
    }
  }, [offerId])

  function copyLink() {
    navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function shareTwitter() {
    const text = encodeURIComponent(
      `I'm selling "${escrow?.title}" for ${escrow ? lamportsToSol(escrow.amount).toFixed(4) : "?"} SOL with secure escrow!`
    )
    const url = encodeURIComponent(window.location.href)
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${url}`, "_blank")
  }

  function shareWhatsApp() {
    const text = encodeURIComponent(
      `I'm selling "${escrow?.title}" for ${escrow ? lamportsToSol(escrow.amount).toFixed(4) : "?"} SOL.\n\nUse this secure escrow link: ${window.location.href}\n\nFunds are protected until you confirm receipt!`
    )
    window.open(`https://wa.me/?text=${text}`, "_blank")
  }

  function shareTelegram() {
    const text = encodeURIComponent(
      `Check out this escrow: "${escrow?.title}" for ${escrow ? lamportsToSol(escrow.amount).toFixed(4) : "?"} SOL\n\n${window.location.href}`
    )
    window.open(`https://t.me/share/url?url=${window.location.href}&text=${text}`, "_blank")
  }

  function getStatusColor(status: string): string {
    switch (status) {
      case "Created": return "bg-amber-500/10 text-amber-500 border-amber-500/20"
      case "Funded": return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
      case "Released": return "bg-blue-500/10 text-blue-500 border-blue-500/20"
      case "Disputed": return "bg-red-500/10 text-red-500 border-red-500/20"
      case "Resolved": return "bg-purple-500/10 text-purple-500 border-purple-500/20"
      default: return "bg-slate-500/10 text-slate-500 border-slate-500/20"
    }
  }

  function getStatusLabel(status: string): string {
    switch (status) {
      case "Created": return "Awaiting Payment"
      case "Funded": return "Funds Deposited"
      case "Released": return "Completed"
      case "Disputed": return "Under Review"
      case "Resolved": return "Resolved"
      default: return status
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-background)]">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-primary)]">
          <Shield className="h-7 w-7 text-white" />
        </div>
        <Loader2 className="mt-6 h-6 w-6 animate-spin text-[var(--color-primary)]" />
        <p className="mt-4 text-[var(--color-muted-foreground)]">Loading escrow...</p>
      </main>
    )
  }

  if (!escrow) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-background)]">
        <Shield className="h-16 w-16 text-[var(--color-muted-foreground)]" />
        <h1 className="mt-4 text-2xl font-bold">Escrow Not Found</h1>
        <p className="mt-2 text-center text-[var(--color-muted-foreground)] max-w-md">
          This escrow link is invalid or has been removed.
        </p>
        <Button onClick={() => router.push("/")} className="mt-6 bg-[var(--color-primary)] hover:bg-emerald-600">
          Go to SafeSales
        </Button>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen flex-col bg-[var(--color-background)]">
      <header className="border-b border-[var(--color-border)] px-6 py-4">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <div 
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => router.push("/")}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-semibold">SafeSales</span>
          </div>
        </div>
      </header>

      <section className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg">
          <div className="mb-4 text-center">
            <Badge className={getStatusColor(escrow.status)}>
              {getStatusLabel(escrow.status)}
            </Badge>
          </div>

          <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
            <CardHeader className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-primary)]">
                <Shield className="h-9 w-9 text-white" />
              </div>
              <CardTitle className="text-2xl">{escrow.title}</CardTitle>
              {escrow.description && (
                <CardDescription className="mt-2 text-[var(--color-muted-foreground)]">
                  {escrow.description}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-6 text-center">
                <p className="text-sm text-[var(--color-muted-foreground)]">Escrow Amount</p>
                <p className="mt-1 text-4xl font-bold font-mono text-[var(--color-primary)]">
                  {lamportsToSol(escrow.amount).toFixed(4)} SOL
                </p>
              </div>

              {escrow.status === "Created" && (
                <>
                  <Button
                    onClick={() => publicKey ? router.push(`/escrow/${offerId}`) : setVisible(true)}
                    className="w-full bg-[var(--color-primary)] hover:bg-emerald-600"
                    size="lg"
                  >
                    {publicKey ? (
                      <>
                        <Shield className="mr-2 h-5 w-5" />
                        Deposit Funds
                      </>
                    ) : (
                      "Connect Wallet to Pay"
                    )}
                  </Button>

                  <div className="border-t border-[var(--color-border)] pt-4">
                    <p className="mb-3 text-center text-sm font-medium">Or share with the seller</p>
                    <div className="grid grid-cols-3 gap-3">
                      <Button onClick={shareTwitter} variant="outline" size="sm" className="bg-[#1DA1F2]/10 hover:bg-[#1DA1F2]/20">
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                        </svg>
                      </Button>
                      <Button onClick={shareWhatsApp} variant="outline" size="sm" className="bg-[#25D366]/10 hover:bg-[#25D366]/20">
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                        </svg>
                      </Button>
                      <Button onClick={shareTelegram} variant="outline" size="sm" className="bg-[#0088cc]/10 hover:bg-[#0088cc]/20">
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                        </svg>
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {escrow.status === "Funded" && (
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-4 text-center">
                  <p className="font-medium text-emerald-500">Funds Deposited!</p>
                  <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                    Seller has been notified. Awaiting item delivery.
                  </p>
                </div>
              )}

              <div className="border-t border-[var(--color-border)] pt-4">
                <p className="text-center text-xs text-[var(--color-muted-foreground)]">
                  Seller: <code className="font-mono">{escrow.seller.slice(0, 6)}...{escrow.seller.slice(-4)}</code>
                </p>
              </div>
            </CardContent>
          </Card>

          <p className="mt-6 text-center text-xs text-[var(--color-muted-foreground)]">
            Powered by Solana • Funds secured in smart contract
          </p>
        </div>
      </section>
    </main>
  )
}
"use client"

import { useEffect, useState, use } from "react"
import { useWallet } from "@solana/wallet-adapter-react"
import { useWalletModal } from "@solana/wallet-adapter-react-ui"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Shield, Copy, Check, Loader2, ArrowLeft, Clock, AlertTriangle, CheckCircle2 } from "lucide-react"
import { lamportsToSol } from "@/lib/solana"
import { Connection, Transaction } from "@solana/web3.js"

type EscrowStatus = "Created" | "Funded" | "Released" | "Disputed" | "Resolved" | "Cancelled"

interface EscrowData {
  seller: string
  buyer: string | null
  amount: number
  expiresAt: number
  status: EscrowStatus
  title?: string
  description?: string
  imageUrl?: string
}

const connection = new Connection(
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com",
  "confirmed"
)

export default function EscrowPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params)
  const router = useRouter()
  const { publicKey, signTransaction } = useWallet()
  const { setVisible } = useWalletModal()
  const [escrow, setEscrow] = useState<EscrowData | null>(null)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const offerId = resolvedParams.id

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
      const interval = setInterval(loadEscrow, 10000)
      return () => clearInterval(interval)
    }
  }, [offerId])

  async function handleDeposit() {
    if (!publicKey || !signTransaction) {
      setVisible(true)
      return
    }

    setActionLoading("deposit")
    try {
      const response = await fetch(`/api/escrow/${offerId}/deposit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58() }),
      })

      const data = await response.json()
      
      if (data.transaction) {
        const transaction = Transaction.from(Buffer.from(data.transaction, "base64"))
        const signed = await signTransaction(transaction)
        const signature = await connection.sendRawTransaction(signed.serialize())
        console.log("Deposit signature:", signature)
      }

      window.location.reload()
    } catch (error) {
      console.error("Deposit failed:", error)
    } finally {
      setActionLoading(null)
    }
  }

  async function handleRelease() {
    if (!publicKey || !signTransaction) {
      setVisible(true)
      return
    }

    setActionLoading("release")
    try {
      const response = await fetch(`/api/escrow/${offerId}/release`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58() }),
      })

      window.location.reload()
    } catch (error) {
      console.error("Release failed:", error)
    } finally {
      setActionLoading(null)
    }
  }

  async function handleDispute() {
    if (!publicKey || !signTransaction) {
      setVisible(true)
      return
    }

    setActionLoading("dispute")
    try {
      const response = await fetch(`/api/escrow/${offerId}/dispute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58() }),
      })

      window.location.reload()
    } catch (error) {
      console.error("Dispute failed:", error)
    } finally {
      setActionLoading(null)
    }
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function getStatusColor(status: EscrowStatus): string {
    switch (status) {
      case "Created": return "bg-amber-500/10 text-amber-500 border-amber-500/20"
      case "Funded": return "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
      case "Released": return "bg-blue-500/10 text-blue-500 border-blue-500/20"
      case "Disputed": return "bg-red-500/10 text-red-500 border-red-500/20"
      case "Resolved": return "bg-purple-500/10 text-purple-500 border-purple-500/20"
      default: return "bg-slate-500/10 text-slate-500 border-slate-500/20"
    }
  }

  function getTimeRemaining(expiresAt: number): string {
    const now = Math.floor(Date.now() / 1000)
    const remaining = expiresAt - now
    
    if (remaining <= 0) return "Expired"
    
    const hours = Math.floor(remaining / 3600)
    const minutes = Math.floor((remaining % 3600) / 60)
    
    if (hours > 24) {
      const days = Math.floor(hours / 24)
      return `${days}d ${hours % 24}h remaining`
    }
    return `${hours}h ${minutes}m remaining`
  }

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--color-primary)]" />
        <p className="mt-4 text-[var(--color-muted-foreground)]">Loading escrow...</p>
      </main>
    )
  }

  if (!escrow) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center">
        <AlertTriangle className="h-12 w-12 text-amber-500" />
        <h1 className="mt-4 text-2xl font-bold">Escrow Not Found</h1>
        <p className="mt-2 text-[var(--color-muted-foreground)]">
          This escrow does not exist or has been removed.
        </p>
        <Button onClick={() => router.push("/")} className="mt-6">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Home
        </Button>
      </main>
    )
  }

  const isSeller = publicKey?.toBase58() === escrow.seller
  const isBuyer = publicKey?.toBase58() === escrow.buyer
  const isParticipant = isSeller || isBuyer

  return (
    <main className="flex min-h-screen flex-col">
      <header className="border-b border-[var(--color-border)] px-6 py-4">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <div 
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => router.push("/")}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-semibold">SafeSales</span>
          </div>
          <Button variant="ghost" onClick={() => router.push("/")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </div>
      </header>

      <section className="flex flex-1 px-6 py-12">
        <div className="mx-auto w-full max-w-4xl">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">{escrow.title || "Escrow"}</h1>
              {escrow.description && (
                <p className="mt-1 text-[var(--color-muted-foreground)]">{escrow.description}</p>
              )}
            </div>
            <Badge className={getStatusColor(escrow.status)}>
              {escrow.status}
            </Badge>
          </div>

          {escrow.imageUrl && (
            <div className="mb-6 overflow-hidden rounded-xl border border-[var(--color-border)]">
              <img
                src={escrow.imageUrl}
                alt={escrow.title || "Escrow item"}
                className="h-64 w-full object-cover"
              />
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
              <CardHeader>
                <CardTitle>Transaction Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted-foreground)]">Amount</span>
                  <span className="font-mono text-xl font-bold text-[var(--color-primary)]">
                    {lamportsToSol(escrow.amount).toFixed(4)} SOL
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted-foreground)]">Time Remaining</span>
                  <span className="flex items-center gap-1 text-sm">
                    <Clock className="h-4 w-4" />
                    {getTimeRemaining(escrow.expiresAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-muted-foreground)]">Seller</span>
                  <code className="text-sm font-mono">
                    {escrow.seller.slice(0, 6)}...{escrow.seller.slice(-4)}
                  </code>
                </div>
                {escrow.buyer && (
                  <div className="flex justify-between">
                    <span className="text-[var(--color-muted-foreground)]">Buyer</span>
                    <code className="text-sm font-mono">
                      {escrow.buyer.slice(0, 6)}...{escrow.buyer.slice(-4)}
                    </code>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
              <CardHeader>
                <CardTitle>Actions</CardTitle>
                <CardDescription className="text-[var(--color-muted-foreground)]">
                  {!publicKey ? "Connect your wallet to interact" : "Available actions for this escrow"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {escrow.status === "Created" && !escrow.buyer && (
                  <div className="space-y-3">
                    <Button
                      onClick={copyLink}
                      variant="outline"
                      className="w-full"
                    >
                      {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                      {copied ? "Copied!" : "Copy Escrow Link"}
                    </Button>
                    <Button
                      onClick={handleDeposit}
                      disabled={!publicKey || actionLoading !== null}
                      className="w-full bg-[var(--color-primary)] hover:bg-emerald-600"
                    >
                      {actionLoading === "deposit" ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Shield className="mr-2 h-4 w-4" />
                      )}
                      Deposit Funds
                    </Button>
                  </div>
                )}

                {escrow.status === "Funded" && (
                  <div className="space-y-3">
                    {isBuyer && (
                      <>
                        <Button
                          onClick={handleRelease}
                          disabled={actionLoading !== null}
                          className="w-full bg-[var(--color-primary)] hover:bg-emerald-600"
                        >
                          {actionLoading === "release" ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                          )}
                          Release Funds
                        </Button>
                        <Button
                          onClick={handleDispute}
                          variant="destructive"
                          disabled={actionLoading !== null}
                          className="w-full"
                        >
                          {actionLoading === "dispute" ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : (
                            <AlertTriangle className="mr-2 h-4 w-4" />
                          )}
                          Open Dispute
                        </Button>
                      </>
                    )}
                    {isSeller && (
                      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-4">
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                          Waiting for buyer to release funds. Make sure to ship the item and share proof with the buyer.
                        </p>
                      </div>
                    )}
                    {!isParticipant && (
                      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-4">
                        <p className="text-sm text-[var(--color-muted-foreground)]">
                          This escrow has been funded. Only the buyer can release funds or open a dispute.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {(escrow.status === "Released" || escrow.status === "Resolved") && (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-4">
                    <div className="flex items-center gap-2 text-emerald-500">
                      <CheckCircle2 className="h-5 w-5" />
                      <span className="font-medium">Escrow Complete</span>
                    </div>
                    <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
                      {escrow.status === "Released" 
                        ? "Funds have been released to the seller."
                        : "Dispute has been resolved."}
                    </p>
                  </div>
                )}

                {escrow.status === "Disputed" && (
                  <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-4">
                    <div className="flex items-center gap-2 text-red-500">
                      <AlertTriangle className="h-5 w-5" />
                      <span className="font-medium">Under Review</span>
                    </div>
                    <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
                      A dispute has been opened. Funds are frozen until resolved.
                    </p>
                  </div>
                )}

                {!publicKey && (
                  <Button
                    onClick={() => setVisible(true)}
                    className="w-full"
                    variant="outline"
                  >
                    Connect Wallet
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="mt-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-4">
            <h3 className="font-medium">How Escrow Works</h3>
            <div className="mt-3 grid gap-4 md:grid-cols-4">
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">1</div>
                <div>
                  <p className="text-sm font-medium">Create</p>
                  <p className="text-xs text-[var(--color-muted-foreground)]">Seller creates escrow with amount</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">2</div>
                <div>
                  <p className="text-sm font-medium">Deposit</p>
                  <p className="text-xs text-[var(--color-muted-foreground)]">Buyer sends funds to escrow</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">3</div>
                <div>
                  <p className="text-sm font-medium">Ship</p>
                  <p className="text-xs text-[var(--color-muted-foreground)]">Seller ships item to buyer</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">4</div>
                <div>
                  <p className="text-sm font-medium">Release</p>
                  <p className="text-xs text-[var(--color-muted-foreground)]">Buyer confirms and releases</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
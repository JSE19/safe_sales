"use client"

import { useState } from "react"
import { useWallet } from "@solana/wallet-adapter-react"
import { useWalletModal } from "@solana/wallet-adapter-react-ui"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Shield, Upload, Loader2, AlertCircle, Copy, Check, ExternalLink, Share2 } from "lucide-react"
import Link from "next/link"

interface CreateEscrowForm {
  title: string
  description: string
  imageUrl: string
  amount: string
  duration: string
}

interface CreatedEscrow {
  offerId: string
  shareUrl: string
  blinkUrl: string
}

export default function CreateEscrowPage() {
  const router = useRouter()
  const { publicKey, signTransaction } = useWallet()
  const { setVisible } = useWalletModal()
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdEscrow, setCreatedEscrow] = useState<CreatedEscrow | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [form, setForm] = useState<CreateEscrowForm>({
    title: "",
    description: "",
    imageUrl: "",
    amount: "",
    duration: "72",
  })

  async function handleCreateEscrow() {
    if (!publicKey || !signTransaction) {
      setVisible(true)
      return
    }

    if (!form.title || !form.amount) {
      setError("Title and amount are required")
      return
    }

    setIsCreating(true)
    setError(null)

    try {
      const response = await fetch("/api/escrow/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerWallet: publicKey.toBase58(),
          title: form.title,
          description: form.description,
          imageUrl: form.imageUrl,
          amount: parseFloat(form.amount),
          durationHours: parseInt(form.duration) || 72,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to create escrow")
      }

      setCreatedEscrow({
        offerId: data.offerId,
        shareUrl: data.shareUrl,
        blinkUrl: data.blinkUrl,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
      setIsCreating(false)
    }
  }

  function copyToClipboard(text: string, key: string) {
    navigator.clipboard.writeText(text)
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  function shareOnTwitter() {
    const text = encodeURIComponent(
      `Selling "${form.title}" for ${form.amount} SOL with secure escrow powered by SafeSales!`
    )
    const url = encodeURIComponent(createdEscrow?.shareUrl || "")
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${url}`, "_blank")
  }

  function shareOnWhatsApp() {
    const text = encodeURIComponent(
      `I'm selling "${form.title}" for ${form.amount} SOL. Use this secure escrow link: ${createdEscrow?.shareUrl}`
    )
    window.open(`https://wa.me/?text=${text}`, "_blank")
  }

  function shareOnTelegram() {
    const text = encodeURIComponent(
      `Check out this escrow: "${form.title}" for ${form.amount} SOL\n${createdEscrow?.shareUrl}`
    )
    window.open(`https://t.me/share/url?url=${createdEscrow?.shareUrl}&text=${text}`, "_blank")
  }

  function updateForm(field: keyof CreateEscrowForm, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  if (createdEscrow) {
    return (
      <main className="flex min-h-screen flex-col">
        <header className="border-b border-[var(--color-border)] px-6 py-4">
          <div className="mx-auto flex max-w-2xl items-center justify-between">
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
          <div className="w-full max-w-xl">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/20">
                <Check className="h-8 w-8 text-emerald-500" />
              </div>
              <h1 className="text-2xl font-bold text-emerald-500">Escrow Created!</h1>
              <p className="mt-2 text-[var(--color-muted-foreground)]">
                Share this link with your buyer to receive secure payment
              </p>
            </div>

            <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
              <CardHeader>
                <CardTitle>Shareable Link</CardTitle>
                <CardDescription className="text-[var(--color-muted-foreground)]">
                  Send this link to your buyer via WhatsApp, X, or any DM
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-3">
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-sm font-mono truncate">{createdEscrow.shareUrl}</code>
                    <Button 
                      size="sm" 
                      variant="ghost"
                      onClick={() => copyToClipboard(createdEscrow.shareUrl, "link")}
                    >
                      {copied === "link" ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <Button
                    onClick={shareOnTwitter}
                    variant="outline"
                    className="bg-[#1DA1F2]/10 hover:bg-[#1DA1F2]/20 border-[#1DA1F2]/20"
                  >
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    Share on X
                  </Button>
                  <Button
                    onClick={shareOnWhatsApp}
                    variant="outline"
                    className="bg-[#25D366]/10 hover:bg-[#25D366]/20 border-[#25D366]/20"
                  >
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    WhatsApp
                  </Button>
                  <Button
                    onClick={shareOnTelegram}
                    variant="outline"
                    className="bg-[#0088cc]/10 hover:bg-[#0088cc]/20 border-[#0088cc]/20"
                  >
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
                    </svg>
                    Telegram
                  </Button>
                </div>

                <div className="border-t border-[var(--color-border)] pt-4">
                  <Label className="text-sm text-[var(--color-muted-foreground)]">Blink URL (for Solana wallets)</Label>
                  <div className="mt-2 rounded-lg border border-[var(--color-primary)]/20 bg-[var(--color-primary)]/5 p-3">
                    <code className="text-xs font-mono break-all">{createdEscrow.blinkUrl}</code>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <Button
                    onClick={() => router.push(`/escrow/${createdEscrow.offerId}`)}
                    className="flex-1"
                  >
                    <ExternalLink className="mr-2 h-4 w-4" />
                    View Escrow
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setCreatedEscrow(null)
                      setForm({ title: "", description: "", imageUrl: "", amount: "", duration: "72" })
                    }}
                  >
                    Create Another
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen flex-col">
      <header className="border-b border-[var(--color-border)] px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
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
            Cancel
          </Button>
        </div>
      </header>

      <section className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-xl">
          <div className="mb-8">
            <h1 className="text-3xl font-bold">Create Escrow</h1>
            <p className="mt-2 text-[var(--color-muted-foreground)]">
              Create a secure escrow for your sale. Share the link with your buyer via WhatsApp, X, or any platform.
            </p>
          </div>

          <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
            <CardHeader>
              <CardTitle>What are you selling?</CardTitle>
              <CardDescription className="text-[var(--color-muted-foreground)]">
                Fill in the details to create your escrow
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="title">Item Title *</Label>
                <Input
                  id="title"
                  placeholder="iPhone 13 Pro Max"
                  value={form.title}
                  onChange={(e) => updateForm("title", e.target.value)}
                  className="bg-[var(--color-muted)] border-[var(--color-border)]"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <textarea
                  id="description"
                  placeholder="Describe the item you're selling..."
                  value={form.description}
                  onChange={(e) => updateForm("description", e.target.value)}
                  className="min-h-[100px] w-full rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="imageUrl">Image URL (optional)</Label>
                <div className="flex gap-3">
                  <Input
                    id="imageUrl"
                    placeholder="https://..."
                    value={form.imageUrl}
                    onChange={(e) => updateForm("imageUrl", e.target.value)}
                    className="bg-[var(--color-muted)] border-[var(--color-border)]"
                  />
                  <Button variant="outline" disabled>
                    <Upload className="h-4 w-4" />
                  </Button>
                </div>
                {form.imageUrl && (
                  <div className="mt-2 rounded-lg border border-[var(--color-border)] p-2">
                    <img
                      src={form.imageUrl}
                      alt="Preview"
                      className="h-32 w-full rounded object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none"
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="amount">Price (SOL) *</Label>
                  <Input
                    id="amount"
                    type="number"
                    step="0.1"
                    min="0.001"
                    placeholder="4.0"
                    value={form.amount}
                    onChange={(e) => updateForm("amount", e.target.value)}
                    className="bg-[var(--color-muted)] border-[var(--color-border)]"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="duration">Auto-release (hours)</Label>
                  <Input
                    id="duration"
                    type="number"
                    min="1"
                    max="168"
                    placeholder="72"
                    value={form.duration}
                    onChange={(e) => updateForm("duration", e.target.value)}
                    className="bg-[var(--color-muted)] border-[var(--color-border)]"
                  />
                  <p className="text-xs text-[var(--color-muted-foreground)]">
                    Funds auto-release to you after this time (if no dispute)
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 text-amber-500" />
                  <div className="text-sm">
                    <p className="font-medium">How it works</p>
                    <ul className="mt-1 space-y-1 text-[var(--color-muted-foreground)]">
                      <li>1. Create escrow and share link with buyer</li>
                      <li>2. Buyer deposits SOL → locked in secure vault</li>
                      <li>3. You ship item, buyer confirms receipt</li>
                      <li>4. Buyer releases funds to you</li>
                      <li>5. If no release in {form.duration || 72}h, funds auto-release to you</li>
                    </ul>
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/50 bg-red-500/10 p-3">
                  <p className="text-sm text-red-400">{error}</p>
                </div>
              )}

              <Button
                onClick={handleCreateEscrow}
                disabled={isCreating || !publicKey}
                className="w-full bg-[var(--color-primary)] hover:bg-emerald-600"
                size="lg"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Creating Escrow...
                  </>
                ) : !publicKey ? (
                  "Connect Wallet to Create"
                ) : (
                  <>
                    <Shield className="mr-2 h-5 w-5" />
                    Create Escrow
                  </>
                )}
              </Button>

              {publicKey && (
                <p className="text-center text-xs text-[var(--color-muted-foreground)]">
                  Creating as <code className="font-mono text-[var(--color-primary)]">{publicKey.toBase58().slice(0, 8)}...{publicKey.toBase58().slice(-4)}</code>
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  )
}
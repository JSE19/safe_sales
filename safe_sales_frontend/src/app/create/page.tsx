"use client"

import { useState } from "react"
import { useWallet } from "@solana/wallet-adapter-react"
import { useWalletModal } from "@solana/wallet-adapter-react-ui"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Shield, Upload, Loader2, AlertCircle } from "lucide-react"

interface CreateEscrowForm {
  title: string
  description: string
  imageUrl: string
  amount: string
  duration: string
}

export default function CreateEscrowPage() {
  const router = useRouter()
  const { publicKey, signTransaction } = useWallet()
  const { setVisible } = useWalletModal()
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
          durationHours: parseInt(form.duration),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Failed to create escrow")
      }

      router.push(`/escrow/${data.offerId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
      setIsCreating(false)
    }
  }

  function updateForm(field: keyof CreateEscrowForm, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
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
              Create a secure escrow for your sale. Share the link with your buyer.
            </p>
          </div>

          <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
            <CardHeader>
              <CardTitle>Escrow Details</CardTitle>
              <CardDescription className="text-[var(--color-muted-foreground)]">
                Fill in the details of what you are selling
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
                <Label htmlFor="imageUrl">Image URL</Label>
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
                  <Label htmlFor="amount">Amount (SOL) *</Label>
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
                  <Label htmlFor="duration">Duration (hours)</Label>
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
                </div>
              </div>

              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 text-[var(--color-primary)]" />
                  <div className="text-sm">
                    <p className="font-medium">How it works</p>
                    <ul className="mt-1 space-y-1 text-[var(--color-muted-foreground)]">
                      <li>1. Create the escrow and share the link with your buyer</li>
                      <li>2. Buyer deposits funds (locked until release)</li>
                      <li>3. You ship the item and share proof</li>
                      <li>4. Buyer releases funds to you</li>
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
                    Creating...
                  </>
                ) : !publicKey ? (
                  "Connect Wallet to Continue"
                ) : (
                  <>
                    <Shield className="mr-2 h-5 w-5" />
                    Create Escrow
                  </>
                )}
              </Button>

              {publicKey && (
                <p className="text-center text-xs text-[var(--color-muted-foreground)]">
                  Connected as{" "}
                  <code className="font-mono text-[var(--color-primary)]">
                    {publicKey.toBase58().slice(0, 8)}...{publicKey.toBase58().slice(-4)}
                  </code>
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  )
}
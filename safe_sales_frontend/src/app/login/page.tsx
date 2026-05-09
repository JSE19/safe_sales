"use client"

import { useState } from "react"
import { useWallet } from "@solana/wallet-adapter-react"
import { useWalletModal } from "@solana/wallet-adapter-react-ui"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Shield, Wallet, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"

export default function LoginPage() {
  const router = useRouter()
  const { signMessage, publicKey, connected } = useWallet()
  const { setVisible } = useWalletModal()
  const [isConnectingWallet, setIsConnectingWallet] = useState(false)
  const [walletError, setWalletError] = useState<string | null>(null)

  async function handleWalletConnect() {
    if (!publicKey) {
      setVisible(true)
      return
    }

    setIsConnectingWallet(true)
    setWalletError(null)

    try {
      const message = `Sign this message to verify wallet ownership.\n\nWallet: ${publicKey.toBase58()}\nTimestamp: ${Date.now()}`
      const signature = await signMessage?.(new TextEncoder().encode(message))
      
      if (!signature) {
        setWalletError("Signature cancelled")
        setIsConnectingWallet(false)
        return
      }

      const response = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet_address: publicKey.toBase58(),
          signature: Array.from(signature),
          message,
        }),
      })

      if (response.ok) {
        router.push("/")
        router.refresh()
      } else {
        const data = await response.json()
        setWalletError(data.error || "Authentication failed")
        setIsConnectingWallet(false)
      }
    } catch (error) {
      console.error("Wallet sign in failed:", error)
      setWalletError("Failed to sign message. Please try again.")
      setIsConnectingWallet(false)
    }
  }

  function handleGoogleSignIn() {
    window.location.href = "/api/auth/signin/google"
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0f2744] via-[#0a1628] to-[#0a1628]" />
      
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--color-primary)]">
            <Shield className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 text-2xl font-bold">Welcome to SafeSales</h1>
          <p className="mt-2 text-center text-[var(--color-muted-foreground)]">
            Secure P2P escrow powered by Solana
          </p>
        </div>

        <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
          <CardHeader>
            <CardTitle className="text-center">Sign In</CardTitle>
            <CardDescription className="text-center">
              Choose your authentication method
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              onClick={handleGoogleSignIn}
              className="w-full h-12 bg-white text-slate-900 hover:bg-slate-100"
              size="lg"
            >
              <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continue with Google
            </Button>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-[var(--color-border)]" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[var(--color-card)] px-2 text-[var(--color-muted-foreground)]">
                  Or
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-[var(--color-muted-foreground)]">Solana Wallet</span>
                {publicKey ? (
                  <code className="text-xs font-mono text-[var(--color-primary)]">
                    {publicKey.toBase58().slice(0, 8)}...{publicKey.toBase58().slice(-4)}
                  </code>
                ) : (
                  <span className="text-xs text-[var(--color-muted-foreground)]">Not connected</span>
                )}
              </div>
            </div>

            {walletError && (
              <p className="text-sm text-red-400">{walletError}</p>
            )}

            <Button
              onClick={handleWalletConnect}
              className="w-full bg-[var(--color-primary)] hover:bg-emerald-600"
              size="lg"
            >
              {isConnectingWallet ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Wallet className="mr-2 h-5 w-5" />
                  {publicKey ? "Sign Message" : "Connect Wallet"}
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-xs text-[var(--color-muted-foreground)]">
          By continuing, you agree to our Terms of Service and Privacy Policy
        </p>
      </div>
    </main>
  )
}
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Shield, Zap, Globe, Plus, TrendingUp, Clock, CheckCircle2, AlertTriangle } from "lucide-react"
import { db } from "@/lib/db"

type EscrowRow = {
  id: number
  offer_id: string
  title: string
  amount: number
  status: string
  created_at: string
}

async function getEscrowStats(wallet: string) {
  const escrows = db.prepare(
    "SELECT * FROM escrows WHERE seller_id = ? ORDER BY created_at DESC LIMIT 50"
  ).all(wallet) as EscrowRow[]

  const total = escrows.length
  const active = escrows.filter(e => e.status === "Funded" || e.status === "Created").length
  const completed = escrows.filter(e => e.status === "Released" || e.status === "Resolved").length
  const totalVolume = escrows.reduce((sum, e) => sum + e.amount, 0) / 1_000_000_000

  return { total, active, completed, totalVolume }
}

function formatSol(lamports: number): string {
  return (lamports / 1_000_000_000).toFixed(2)
}

export default async function Home() {
  const session = await auth()
  const wallet = session?.user?.wallet || null

  let stats = { total: 0, active: 0, completed: 0, totalVolume: 0 }

  if (wallet) {
    stats = await getEscrowStats(wallet)
  }

  return (
    <main className="flex min-h-screen flex-col">
      <header className="border-b border-[var(--color-border)] px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-semibold">SafeSales</span>
          </div>
          <div className="flex items-center gap-4">
            {wallet ? (
              <>
                <span className="text-sm text-[var(--color-muted-foreground)]">
                  <code className="font-mono">{wallet.slice(0, 6)}...{wallet.slice(-4)}</code>
                </span>
                <Link href="/create">
                  <Button size="sm">
                    <Plus className="mr-2 h-4 w-4" />
                    New Escrow
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost">Sign In</Button>
                </Link>
                <Link href="/create">
                  <Button>Create Escrow</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {wallet ? (
        <section className="flex flex-1 px-6 py-12">
          <div className="mx-auto w-full max-w-7xl">
            <div className="mb-8">
              <h1 className="text-3xl font-bold">Welcome back</h1>
              <p className="mt-2 text-[var(--color-muted-foreground)]">
                Track your escrow transactions and performance
              </p>
            </div>

            <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
                    Total Volume
                  </CardTitle>
                  <TrendingUp className="h-4 w-4 text-[var(--color-primary)]" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold font-mono">{stats.totalVolume.toFixed(2)}</div>
                  <p className="text-xs text-[var(--color-muted-foreground)]">SOL</p>
                </CardContent>
              </Card>

              <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
                    Active Deals
                  </CardTitle>
                  <Clock className="h-4 w-4 text-amber-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{stats.active}</div>
                  <p className="text-xs text-[var(--color-muted-foreground)]">In progress</p>
                </CardContent>
              </Card>

              <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
                    Completed
                  </CardTitle>
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{stats.completed}</div>
                  <p className="text-xs text-[var(--color-muted-foreground)]">Success rate</p>
                </CardContent>
              </Card>

              <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-[var(--color-muted-foreground)]">
                    Total Escrows
                  </CardTitle>
                  <Shield className="h-4 w-4 text-blue-500" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold">{stats.total}</div>
                  <p className="text-xs text-[var(--color-muted-foreground)]">All time</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle>Your Escrows</CardTitle>
                        <CardDescription className="text-[var(--color-muted-foreground)]">
                          Create and manage your escrow transactions
                        </CardDescription>
                      </div>
                      <Link href="/create">
                        <Button size="sm" className="bg-[var(--color-primary)] hover:bg-emerald-600">
                          <Plus className="mr-2 h-4 w-4" />
                          New Escrow
                        </Button>
                      </Link>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <Shield className="h-12 w-12 text-[var(--color-muted-foreground)]" />
                      <p className="mt-4 font-medium">No escrows yet</p>
                      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                        Create your first escrow to start trading securely
                      </p>
                      <Link href="/create" className="mt-4">
                        <Button className="bg-[var(--color-primary)] hover:bg-emerald-600">
                          Create Escrow
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                  <CardHeader>
                    <CardTitle>Quick Start</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Link href="/create" className="block">
                      <Button className="w-full bg-[var(--color-primary)] hover:bg-emerald-600 justify-start">
                        <Plus className="mr-2 h-4 w-4" />
                        Create New Escrow
                      </Button>
                    </Link>
                  </CardContent>
                </Card>

                <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                  <CardHeader>
                    <CardTitle>How It Works</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">1</div>
                        <div>
                          <p className="text-sm font-medium">Create Escrow</p>
                          <p className="text-xs text-[var(--color-muted-foreground)]">Set amount and share link</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">2</div>
                        <div>
                          <p className="text-sm font-medium">Buyer Deposits</p>
                          <p className="text-xs text-[var(--color-muted-foreground)]">Funds locked in escrow</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">3</div>
                        <div>
                          <p className="text-sm font-medium">Ship & Confirm</p>
                          <p className="text-xs text-[var(--color-muted-foreground)]">Item shipped, buyer releases</p>
                        </div>
                      </div>
                      <div className="flex items-start gap-3">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--color-primary)] text-xs font-bold text-white">4</div>
                        <div>
                          <p className="text-sm font-medium">Complete</p>
                          <p className="text-xs text-[var(--color-muted-foreground)]">Seller receives funds</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="flex flex-1 items-center justify-center px-6 py-24">
            <div className="mx-auto max-w-4xl text-center">
              <h1 className="text-5xl font-bold tracking-tight mb-6">
                P2P Escrow for
                <span className="text-[var(--color-primary)]"> Solana</span>
              </h1>
              <p className="text-xl text-[var(--color-muted-foreground)] mb-12 max-w-2xl mx-auto">
                Trustless escrow for peer-to-peer commerce. Create shareable links, 
                accept deposits, and release funds securely on-chain.
              </p>
              <div className="flex items-center justify-center gap-4">
                <Link href="/create">
                  <Button size="lg" className="bg-[var(--color-primary)] hover:bg-emerald-600">
                    <Zap className="mr-2 h-4 w-4" />
                    Start Escrow
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="lg" variant="outline">
                    <Globe className="mr-2 h-4 w-4" />
                    Sign In
                  </Button>
                </Link>
              </div>
            </div>
          </section>

          <section className="border-t border-[var(--color-border)] px-6 py-16">
            <div className="mx-auto grid max-w-6xl gap-6 md:grid-cols-3">
              <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5 text-[var(--color-primary)]" />
                    Secure by Design
                  </CardTitle>
                  <CardDescription className="text-[var(--color-muted-foreground)]">
                    Funds locked in PDAs until both parties agree
                  </CardDescription>
                </CardHeader>
              </Card>
              <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Zap className="h-5 w-5 text-[var(--color-primary)]" />
                    Instant Settlement
                  </CardTitle>
                  <CardDescription className="text-[var(--color-muted-foreground)]">
                    Sub-second transactions on Solana blockchain
                  </CardDescription>
                </CardHeader>
              </Card>
              <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="h-5 w-5 text-[var(--color-primary)]" />
                    Shareable Links
                  </CardTitle>
                  <CardDescription className="text-[var(--color-muted-foreground)]">
                    Create escrow links that work in any DM
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>
          </section>
        </>
      )}

      <footer className="border-t border-[var(--color-border)] px-6 py-8 text-center text-sm text-[var(--color-muted-foreground)]">
        <p>Built on Solana • Powered by PDAs</p>
      </footer>
    </main>
  )
}
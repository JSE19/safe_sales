import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Shield, Plus, TrendingUp, Clock, CheckCircle2, AlertTriangle, ArrowUpRight } from "lucide-react"

type EscrowRow = {
  id: number
  offer_id: string
  title: string
  description: string | null
  image_url: string | null
  seller_id: string
  escrow_pda: string
  vault_pda: string
  amount: number
  expires_at: number
  status: string
  created_at: string
}

async function getEscrowStats(wallet: string) {
  const escrows = db.prepare(
    "SELECT * FROM escrows WHERE seller_id = ? OR 1=1 ORDER BY created_at DESC LIMIT 50"
  ).all(wallet) as EscrowRow[]

  const total = escrows.length
  const active = escrows.filter(e => e.status === "Funded" || e.status === "Created").length
  const completed = escrows.filter(e => e.status === "Released" || e.status === "Resolved").length
  const disputed = escrows.filter(e => e.status === "Disputed").length
  const totalVolume = escrows.reduce((sum, e) => sum + e.amount, 0) / 1_000_000_000

  return { total, active, completed, disputed, totalVolume }
}

function formatSol(lamports: number): string {
  return (lamports / 1_000_000_000).toFixed(4)
}

function getTimeAgo(timestamp: string): string {
  const now = Math.floor(Date.now() / 1000)
  const then = Math.floor(new Date(timestamp).getTime() / 1000)
  const diff = now - then

  if (diff < 60) return "Just now"
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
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

export default async function DashboardPage() {
  const session = await auth()
  const wallet = session?.user?.wallet || null

  let stats = { total: 0, active: 0, completed: 0, disputed: 0, totalVolume: 0 }
  let recentEscrows: EscrowRow[] = []

  if (wallet) {
    stats = await getEscrowStats(wallet)
    const allEscrows = db.prepare(
      "SELECT * FROM escrows ORDER BY created_at DESC LIMIT 10"
    ).all() as EscrowRow[]
    recentEscrows = allEscrows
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
              <Link href="/login">
                <Button variant="ghost">Sign In</Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <section className="flex flex-1 px-6 py-12">
        <div className="mx-auto w-full max-w-7xl">
          <div className="mb-8">
            <h1 className="text-3xl font-bold">Dashboard</h1>
            <p className="mt-2 text-[var(--color-muted-foreground)]">
              {wallet 
                ? "Track your escrow transactions and performance"
                : "Connect your wallet to view your escrows"}
            </p>
          </div>

          {!wallet ? (
            <div className="flex flex-col items-center justify-center py-24">
              <Shield className="h-16 w-16 text-[var(--color-muted-foreground)]" />
              <h2 className="mt-4 text-xl font-semibold">Connect Your Wallet</h2>
              <p className="mt-2 text-center text-[var(--color-muted-foreground)] max-w-md">
                Sign in with your Solana wallet or Google account to view your escrow dashboard and create new escrows.
              </p>
              <Link href="/login">
                <Button className="mt-6 bg-[var(--color-primary)] hover:bg-emerald-600">
                  Connect Wallet
                </Button>
              </Link>
            </div>
          ) : (
            <>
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
                      Disputed
                    </CardTitle>
                    <AlertTriangle className="h-4 w-4 text-red-500" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold">{stats.disputed}</div>
                    <p className="text-xs text-[var(--color-muted-foreground)]">Need resolution</p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                    <CardHeader>
                      <CardTitle>Recent Activity</CardTitle>
                      <CardDescription className="text-[var(--color-muted-foreground)]">
                        Your latest escrow transactions
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {recentEscrows.length === 0 ? (
                        <div className="flex flex-col items-center py-8">
                          <p className="text-[var(--color-muted-foreground)]">No escrows yet</p>
                          <Link href="/create" className="mt-4">
                            <Button variant="outline" size="sm">
                              Create Your First Escrow
                            </Button>
                          </Link>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {recentEscrows.map((escrow) => (
                            <Link
                              key={escrow.offer_id}
                              href={`/escrow/${escrow.offer_id}`}
                              className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-4 hover:bg-[var(--color-muted)] transition-colors"
                            >
                              <div className="flex items-center gap-4">
                                {escrow.image_url ? (
                                  <img
                                    src={escrow.image_url}
                                    alt={escrow.title}
                                    className="h-12 w-12 rounded-lg object-cover"
                                  />
                                ) : (
                                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-muted)]">
                                    <Shield className="h-6 w-6 text-[var(--color-muted-foreground)]" />
                                  </div>
                                )}
                                <div>
                                  <p className="font-medium">{escrow.title}</p>
                                  <p className="text-sm text-[var(--color-muted-foreground)]">
                                    {formatSol(escrow.amount)} SOL • {getTimeAgo(escrow.created_at)}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                <Badge className={getStatusColor(escrow.status)}>
                                  {escrow.status}
                                </Badge>
                                <ArrowUpRight className="h-4 w-4 text-[var(--color-muted-foreground)]" />
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <div className="space-y-6">
                  <Card className="bg-[var(--color-card)] border-[var(--color-border)]">
                    <CardHeader>
                      <CardTitle>Quick Actions</CardTitle>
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
            </>
          )}
        </div>
      </section>
    </main>
  )
}
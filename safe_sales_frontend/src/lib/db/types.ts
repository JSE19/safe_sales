export type User = {
  id: string
  email: string | null
  name: string | null
  google_id: string | null
  wallet_pubkey: string | null
  provider: string
  created_at: string
}

export type Escrow = {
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
use anchor_lang::prelude::*;

#[account]
pub struct Config {
    /// The authority allowed to resolve disputes (single admin for now).
    /// This is designed to be swapped later for a multisig/DAO authority.
    pub oracle_authority: Pubkey,
    pub bump: u8,
}

impl Config {
    pub const SEED: &'static [u8] = b"config";
    pub const LEN: usize = 8 + 32 + 1;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum EscrowStatus {
    Created,
    Funded,
    Released,
    Disputed,
    Resolved,
    Cancelled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum EscrowResolution {
    PaySeller,
    RefundBuyer,
}

#[account]
pub struct Escrow {
    pub seller: Pubkey,
    pub buyer: Option<Pubkey>,

    /// Amount in lamports for SOL escrow (SPL later).
    pub amount: u64,

    /// Unix timestamps (seconds).
    pub created_at: i64,
    pub expires_at: i64,

    pub status: EscrowStatus,
    pub dispute_opened_at: Option<i64>,
    pub resolution: Option<EscrowResolution>,

    /// Offer id / hash used in PDA seeds; stored for indexing/debug.
    pub offer_id: [u8; 32],

    pub bump: u8,
    pub vault_bump: u8,
}

impl Escrow {
    pub const SEED: &'static [u8] = b"escrow";
    pub const VAULT_SEED: &'static [u8] = b"vault";

    // Anchor account discriminator (8) + fields
    pub const LEN: usize = 8
        + 32 // seller
        + 1 + 32 // buyer: Option<Pubkey>
        + 8 // amount
        + 8 // created_at
        + 8 // expires_at
        + 1 // status enum
        + 1 + 8 // dispute_opened_at: Option<i64>
        + 1 + 1 // resolution: Option<enum>
        + 32 // offer_id
        + 1 // bump
        + 1; // vault_bump
}


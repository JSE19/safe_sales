use anchor_lang::prelude::*;

#[constant]
pub const SEED: &str = "anchor";

// PDA seeds used by the escrow program (bytes, not strings).
pub const CONFIG_SEED: &[u8] = b"config";
pub const ESCROW_SEED: &[u8] = b"escrow";
pub const VAULT_SEED: &[u8] = b"vault";

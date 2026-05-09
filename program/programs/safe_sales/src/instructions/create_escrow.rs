use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::{
    error::SafeSalesError, Config, Escrow, EscrowStatus, CONFIG_SEED, ESCROW_SEED, VAULT_SEED,
};

#[derive(Accounts)]
#[instruction(offer_id: [u8; 32])]
pub struct CreateEscrow<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, Config>,

    #[account(
        init,
        payer = seller,
        space = Escrow::LEN,
        seeds = [ESCROW_SEED, seller.key().as_ref(), &offer_id],
        bump
    )]
    pub escrow: Account<'info, Escrow>,

    /// CHECK: Vault PDA address; created in handler via system_program::create_account.
    #[account(mut)]
    pub vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub seller: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<CreateEscrow>, offer_id: [u8; 32], amount: u64, expires_at: i64) -> Result<()> {
    require!(amount > 0, SafeSalesError::InvalidAmount);

    let now = Clock::get()?.unix_timestamp;
    // Seller-provided expires_at must be in the future; 72h logic enforced off-chain for now.
    require!(expires_at > now, SafeSalesError::EscrowExpired);

    let escrow = &mut ctx.accounts.escrow;
    escrow.seller = ctx.accounts.seller.key();
    escrow.buyer = None;
    escrow.amount = amount;
    escrow.created_at = now;
    escrow.expires_at = expires_at;
    escrow.status = EscrowStatus::Created;
    escrow.dispute_opened_at = None;
    escrow.resolution = None;
    escrow.offer_id = offer_id;
    escrow.bump = ctx.bumps.escrow;

    // Create the vault PDA as an empty system-owned account that can hold lamports.
    let (expected_vault, vault_bump) = Pubkey::find_program_address(
        &[VAULT_SEED, escrow.key().as_ref()],
        ctx.program_id,
    );
    require!(
        ctx.accounts.vault.key() == expected_vault,
        SafeSalesError::InvalidEscrowState
    );
    escrow.vault_bump = vault_bump;

    let rent = Rent::get()?;
    let lamports = rent.minimum_balance(0).max(890880); // Rent-exempt for 0-byte account
    let escrow_key = escrow.key();
    let signer_seeds: &[&[u8]] = &[VAULT_SEED, escrow_key.as_ref(), &[vault_bump]];

    let ix = system_program::CreateAccount {
        from: ctx.accounts.seller.to_account_info(),
        to: ctx.accounts.vault.to_account_info(),
    };
    let signer_seeds_arr = [signer_seeds];
    let cpi = CpiContext::new_with_signer(
        ctx.accounts.system_program.to_account_info(),
        ix,
        &signer_seeds_arr,
    );
    system_program::create_account(cpi, lamports, 0, &system_program::ID)?;

    Ok(())
}


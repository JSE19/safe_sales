use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::{error::SafeSalesError, Escrow, EscrowStatus, ESCROW_SEED, VAULT_SEED};

#[derive(Accounts)]
#[instruction(offer_id: [u8; 32])]
pub struct Deposit<'info> {
    #[account(
        mut,
        seeds = [ESCROW_SEED, escrow.seller.as_ref(), &offer_id],
        bump = escrow.bump
    )]
    pub escrow: Account<'info, Escrow>,

    #[account(
        mut,
        seeds = [VAULT_SEED, escrow.key().as_ref()],
        bump = escrow.vault_bump
    )]
    pub vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub buyer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<Deposit>, _offer_id: [u8; 32]) -> Result<()> {
    let escrow = &mut ctx.accounts.escrow;

    require!(
        escrow.status == EscrowStatus::Created,
        SafeSalesError::InvalidEscrowState
    );

    let now = Clock::get()?.unix_timestamp;
    require!(now < escrow.expires_at, SafeSalesError::EscrowExpired);

    // Lock the buyer on first deposit.
    escrow.buyer = Some(ctx.accounts.buyer.key());
    escrow.status = EscrowStatus::Funded;

    // Move lamports from buyer to vault PDA.
    let ix = system_program::Transfer {
        from: ctx.accounts.buyer.to_account_info(),
        to: ctx.accounts.vault.to_account_info(),
    };
    let cpi = CpiContext::new(ctx.accounts.system_program.to_account_info(), ix);
    system_program::transfer(cpi, escrow.amount)?;

    Ok(())
}


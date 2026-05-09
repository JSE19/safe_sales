use anchor_lang::prelude::*;

use crate::{error::SafeSalesError, Escrow, EscrowStatus, ESCROW_SEED, VAULT_SEED};

#[derive(Accounts)]
#[instruction(offer_id: [u8; 32])]
pub struct ClaimTimeout<'info> {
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
    pub seller: Signer<'info>,
}

pub fn handler(ctx: Context<ClaimTimeout>, _offer_id: [u8; 32]) -> Result<()> {
    let escrow = &mut ctx.accounts.escrow;

    require!(
        ctx.accounts.seller.key() == escrow.seller,
        SafeSalesError::UnauthorizedSeller
    );
    require!(
        escrow.status == EscrowStatus::Funded,
        SafeSalesError::InvalidEscrowState
    );
    // If a dispute is open, seller cannot claim by timeout.
    require!(
        escrow.dispute_opened_at.is_none(),
        SafeSalesError::InvalidEscrowState
    );

    let now = Clock::get()?.unix_timestamp;
    require!(now >= escrow.expires_at, SafeSalesError::EscrowNotExpired);

    let amount = escrow.amount;
    **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= amount;
    **ctx.accounts.seller.to_account_info().try_borrow_mut_lamports()? += amount;

    escrow.status = EscrowStatus::Released;

    Ok(())
}


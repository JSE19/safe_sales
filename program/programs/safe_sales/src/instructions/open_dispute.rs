use anchor_lang::prelude::*;

use crate::{error::SafeSalesError, Escrow, EscrowStatus, ESCROW_SEED};

#[derive(Accounts)]
#[instruction(offer_id: [u8; 32])]
pub struct OpenDispute<'info> {
    #[account(
        mut,
        seeds = [ESCROW_SEED, escrow.seller.as_ref(), &offer_id],
        bump = escrow.bump
    )]
    pub escrow: Account<'info, Escrow>,

    #[account(mut)]
    pub buyer: Signer<'info>,
}

pub fn handler(ctx: Context<OpenDispute>, _offer_id: [u8; 32]) -> Result<()> {
    let escrow = &mut ctx.accounts.escrow;

    require!(
        escrow.status == EscrowStatus::Funded,
        SafeSalesError::InvalidEscrowState
    );

    let buyer_key = escrow.buyer.ok_or(SafeSalesError::BuyerNotSet)?;
    require!(
        ctx.accounts.buyer.key() == buyer_key,
        SafeSalesError::UnauthorizedBuyer
    );

    require!(
        escrow.dispute_opened_at.is_none(),
        SafeSalesError::DisputeAlreadyOpened
    );

    let now = Clock::get()?.unix_timestamp;
    // Must dispute before expiry to block timeout.
    require!(now < escrow.expires_at, SafeSalesError::EscrowExpired);

    escrow.dispute_opened_at = Some(now);
    escrow.status = EscrowStatus::Disputed;

    Ok(())
}


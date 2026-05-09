use anchor_lang::prelude::*;

use crate::{
    error::SafeSalesError, Config, Escrow, EscrowResolution, EscrowStatus, CONFIG_SEED, ESCROW_SEED,
    VAULT_SEED,
};

#[derive(Accounts)]
#[instruction(offer_id: [u8; 32])]
pub struct ResolveDispute<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, Config>,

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

    /// Seller system account (only receives funds if oracle decides so).
    #[account(mut, address = escrow.seller)]
    pub seller: SystemAccount<'info>,

    /// Buyer system account (only receives funds if oracle decides so).
    /// CHECK: must match escrow.buyer; validated in handler.
    #[account(mut)]
    pub buyer: UncheckedAccount<'info>,

    pub oracle_authority: Signer<'info>,
}

pub fn handler(ctx: Context<ResolveDispute>, _offer_id: [u8; 32], decision: EscrowResolution) -> Result<()> {
    require!(
        ctx.accounts.oracle_authority.key() == ctx.accounts.config.oracle_authority,
        SafeSalesError::UnauthorizedOracle
    );

    let escrow = &mut ctx.accounts.escrow;
    require!(
        escrow.status == EscrowStatus::Disputed,
        SafeSalesError::InvalidEscrowState
    );
    require!(
        escrow.dispute_opened_at.is_some(),
        SafeSalesError::DisputeNotOpened
    );

    let buyer_key = escrow.buyer.ok_or(SafeSalesError::BuyerNotSet)?;
    require!(
        ctx.accounts.buyer.key() == buyer_key,
        SafeSalesError::UnauthorizedBuyer
    );

    let amount = escrow.amount;
    match decision {
        EscrowResolution::PaySeller => {
            **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= amount;
            **ctx.accounts.seller.to_account_info().try_borrow_mut_lamports()? += amount;
        }
        EscrowResolution::RefundBuyer => {
            **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= amount;
            **ctx.accounts.buyer.to_account_info().try_borrow_mut_lamports()? += amount;
        }
    }

    escrow.resolution = Some(decision);
    escrow.status = EscrowStatus::Resolved;

    Ok(())
}


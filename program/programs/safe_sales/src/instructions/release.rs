use anchor_lang::prelude::*;

use crate::{error::SafeSalesError, Escrow, EscrowStatus, ESCROW_SEED, VAULT_SEED};

#[derive(Accounts)]
#[instruction(offer_id: [u8; 32])]
pub struct Release<'info> {
    #[account(
        mut,
        seeds = [ESCROW_SEED, escrow.seller.as_ref(), &offer_id],
        bump = escrow.bump
    )]
    pub escrow: Account<'info, Escrow>,

    /// Vault PDA holding lamports.
    #[account(
        mut,
        seeds = [VAULT_SEED, escrow.key().as_ref()],
        bump = escrow.vault_bump
    )]
    pub vault: UncheckedAccount<'info>,

    /// Seller receives the lamports.
    #[account(mut, address = escrow.seller)]
    pub seller: SystemAccount<'info>,

    #[account(mut)]
    pub buyer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<Release>, _offer_id: [u8; 32]) -> Result<()> {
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

    // Transfer lamports out of the vault PDA to the seller.
    let amount = escrow.amount;
    **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= amount;
    **ctx.accounts.seller.to_account_info().try_borrow_mut_lamports()? += amount;

    escrow.status = EscrowStatus::Released;

    Ok(())
}


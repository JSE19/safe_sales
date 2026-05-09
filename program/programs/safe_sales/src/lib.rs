pub mod constants;
pub mod error;
pub mod state;

use anchor_lang::prelude::*;
use anchor_lang::system_program;

pub use constants::*;
pub use error::SafeSalesError;
pub use state::*;

declare_id!("5FswKGDJfWyQPc6av8PhNXKLzNGyasGLtD5ioU6tkyse");

#[derive(Accounts)]
pub struct Initialize {}

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(
        init,
        payer = payer,
        space = Config::LEN,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, Config>,

    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: stored as a pubkey only; may be any authority (single admin now).
    pub oracle_authority: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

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
    /// CHECK: PDA vault (system account) holding lamports.
    pub vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub buyer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(offer_id: [u8; 32])]
pub struct Release<'info> {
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
    /// CHECK: PDA vault holding lamports.
    pub vault: UncheckedAccount<'info>,

    /// Seller receives the lamports.
    #[account(mut, address = escrow.seller)]
    pub seller: SystemAccount<'info>,

    #[account(mut)]
    pub buyer: Signer<'info>,
}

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
    /// CHECK: PDA vault holding lamports.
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
    /// CHECK: PDA vault holding lamports.
    pub vault: UncheckedAccount<'info>,

    #[account(mut)]
    pub seller: Signer<'info>,
}

#[program]
mod safe_sales {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        msg!("Greetings from: {:?}", ctx.program_id);
        Ok(())
    }

    pub fn initialize_config(ctx: Context<InitializeConfig>) -> Result<()> {
        require!(
            ctx.accounts.oracle_authority.key() != Pubkey::default(),
            SafeSalesError::UnauthorizedOracle
        );

        let config = &mut ctx.accounts.config;
        config.oracle_authority = ctx.accounts.oracle_authority.key();
        config.bump = ctx.bumps.config;
        Ok(())
    }

    pub fn create_escrow(
        ctx: Context<CreateEscrow>,
        offer_id: [u8; 32],
        amount: u64,
        expires_at: i64,
    ) -> Result<()> {
        require!(amount > 0, SafeSalesError::InvalidAmount);

        let now = Clock::get()?.unix_timestamp;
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
        let escrow_key = escrow.key();
        let (expected_vault, vault_bump) =
            Pubkey::find_program_address(&[VAULT_SEED, escrow_key.as_ref()], ctx.program_id);
        require!(
            ctx.accounts.vault.key() == expected_vault,
            SafeSalesError::InvalidEscrowState
        );
        escrow.vault_bump = vault_bump;

        let rent = Rent::get()?;
        let lamports = rent.minimum_balance(0);

        let signer_seeds: &[&[u8]] = &[VAULT_SEED, escrow_key.as_ref(), &[vault_bump]];
        let signer_seeds_arr = [signer_seeds];

        let ix = system_program::CreateAccount {
            from: ctx.accounts.seller.to_account_info(),
            to: ctx.accounts.vault.to_account_info(),
        };
        let cpi = CpiContext::new_with_signer(
            ctx.accounts.system_program.to_account_info(),
            ix,
            &signer_seeds_arr,
        );
        system_program::create_account(cpi, lamports, 0, &system_program::ID)?;

        Ok(())
    }

    pub fn deposit(ctx: Context<Deposit>, _offer_id: [u8; 32]) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        require!(
            escrow.status == EscrowStatus::Created,
            SafeSalesError::InvalidEscrowState
        );

        let now = Clock::get()?.unix_timestamp;
        require!(now < escrow.expires_at, SafeSalesError::EscrowExpired);

        // Ensure the vault is the correct PDA for this escrow.
        let escrow_key = escrow.key();
        let (expected_vault, _) =
            Pubkey::find_program_address(&[VAULT_SEED, escrow_key.as_ref()], ctx.program_id);
        require!(
            ctx.accounts.vault.key() == expected_vault,
            SafeSalesError::InvalidEscrowState
        );

        // Lock the buyer on first deposit.
        escrow.buyer = Some(ctx.accounts.buyer.key());
        escrow.status = EscrowStatus::Funded;

        let ix = system_program::Transfer {
            from: ctx.accounts.buyer.to_account_info(),
            to: ctx.accounts.vault.to_account_info(),
        };
        let cpi = CpiContext::new(ctx.accounts.system_program.to_account_info(), ix);
        system_program::transfer(cpi, escrow.amount)?;

        Ok(())
    }

    pub fn release(ctx: Context<Release>, _offer_id: [u8; 32]) -> Result<()> {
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

        let amount = escrow.amount;
        **ctx.accounts.vault.to_account_info().try_borrow_mut_lamports()? -= amount;
        **ctx.accounts.seller.to_account_info().try_borrow_mut_lamports()? += amount;

        escrow.status = EscrowStatus::Released;

        Ok(())
    }

    pub fn open_dispute(ctx: Context<OpenDispute>, _offer_id: [u8; 32]) -> Result<()> {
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
        require!(now < escrow.expires_at, SafeSalesError::EscrowExpired);

        escrow.dispute_opened_at = Some(now);
        escrow.status = EscrowStatus::Disputed;

        Ok(())
    }

    pub fn resolve_dispute(
        ctx: Context<ResolveDispute>,
        _offer_id: [u8; 32],
        decision: EscrowResolution,
    ) -> Result<()> {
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
        require!(ctx.accounts.buyer.key() == buyer_key, SafeSalesError::UnauthorizedBuyer);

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

    pub fn claim_timeout(ctx: Context<ClaimTimeout>, _offer_id: [u8; 32]) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        require!(
            ctx.accounts.seller.key() == escrow.seller,
            SafeSalesError::UnauthorizedSeller
        );
        require!(
            escrow.status == EscrowStatus::Funded,
            SafeSalesError::InvalidEscrowState
        );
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
}

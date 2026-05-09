use anchor_lang::prelude::*;

use crate::{error::SafeSalesError, Config, CONFIG_SEED};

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

pub fn handler(ctx: Context<InitializeConfig>) -> Result<()> {
    require!(
        ctx.accounts.oracle_authority.key() != Pubkey::default(),
        SafeSalesError::UnauthorizedOracle
    );

    let config = &mut ctx.accounts.config;
    config.oracle_authority = ctx.accounts.oracle_authority.key();
    config.bump = ctx.bumps.config;
    Ok(())
}


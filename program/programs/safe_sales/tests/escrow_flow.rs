//! Integration tests (BPF). Run from repo `program/` after `anchor build`:
//! `cargo test -p safe_sales --test escrow_flow`
//!
//! `build.rs` copies `target/deploy/safe_sales.so` to `tests/fixtures/` when it exists.

use anchor_lang::AnchorSerialize;
use safe_sales::{EscrowResolution, CONFIG_SEED, ESCROW_SEED, ID, VAULT_SEED};
use sha2::{Digest, Sha256};
use solana_program_test::{ProgramTest, ProgramTestContext};
use solana_sdk::{
    clock::Clock,
    hash::Hash,
    instruction::{AccountMeta, Instruction},
    pubkey::Pubkey,
    rent::Rent,
    signature::{Keypair, Signer},
    system_instruction,
    system_program,
    transaction::Transaction,
};

fn ix_discriminator(name: &str) -> [u8; 8] {
    let mut preimage = b"global:".to_vec();
    preimage.extend_from_slice(name.as_bytes());
    let hash = Sha256::digest(&preimage);
    let mut out = [0u8; 8];
    out.copy_from_slice(&hash[..8]);
    out
}

fn ix_initialize_config() -> Vec<u8> {
    ix_discriminator("initialize_config").to_vec()
}

fn ix_create_escrow(offer_id: [u8; 32], amount: u64, expires_at: i64) -> Vec<u8> {
    let mut data = ix_discriminator("create_escrow").to_vec();
    let mut body = Vec::new();
    offer_id.serialize(&mut body).unwrap();
    amount.serialize(&mut body).unwrap();
    expires_at.serialize(&mut body).unwrap();
    data.extend_from_slice(&body);
    data
}

fn ix_with_offer_id(name: &str, offer_id: [u8; 32]) -> Vec<u8> {
    let mut data = ix_discriminator(name).to_vec();
    offer_id.serialize(&mut data).unwrap();
    data
}

fn ix_resolve_dispute(offer_id: [u8; 32], decision: EscrowResolution) -> Vec<u8> {
    let mut data = ix_discriminator("resolve_dispute").to_vec();
    offer_id.serialize(&mut data).unwrap();
    decision.serialize(&mut data).unwrap();
    data
}

fn find_config_pda() -> (Pubkey, u8) {
    Pubkey::find_program_address(&[CONFIG_SEED], &ID)
}

fn escrow_pda(seller: &Pubkey, offer_id: &[u8; 32]) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[ESCROW_SEED, seller.as_ref(), offer_id.as_ref()], &ID)
}

fn vault_pda(escrow: &Pubkey) -> (Pubkey, u8) {
    Pubkey::find_program_address(&[VAULT_SEED, escrow.as_ref()], &ID)
}

async fn advance_blockhash(ctx: &mut ProgramTestContext) -> Hash {
    ctx.get_new_latest_blockhash().await.unwrap()
}

async fn process_ix(ctx: &mut ProgramTestContext, ixs: &[Instruction], signers: &[&Keypair]) {
    let blockhash = advance_blockhash(ctx).await;
    let mut all: Vec<&Keypair> = vec![&ctx.payer];
    all.extend_from_slice(signers);
    let tx = Transaction::new_signed_with_payer(ixs, Some(&ctx.payer.pubkey()), &all, blockhash);
    ctx.banks_client.process_transaction(tx).await.unwrap();
}

async fn fund(ctx: &mut ProgramTestContext, to: &Pubkey, lamports: u64) {
    let bh = advance_blockhash(ctx).await;
    let ix = system_instruction::transfer(&ctx.payer.pubkey(), to, lamports);
    let tx = Transaction::new_signed_with_payer(&[ix], Some(&ctx.payer.pubkey()), &[&ctx.payer], bh);
    ctx.banks_client.process_transaction(tx).await.unwrap();
}

async fn setup_ctx() -> ProgramTestContext {
    let mut pt = ProgramTest::new("safe_sales", ID, None);
    pt.set_compute_max_units(1_400_000);
    pt.start_with_context().await
}

#[tokio::test]
async fn happy_path_buyer_releases() {
    let mut ctx = setup_ctx().await;
    let oracle = Keypair::new();
    let seller = Keypair::new();
    let buyer = Keypair::new();
    let rent = Rent::default();
    let min_rent = rent.minimum_balance(0).max(1_000_000);
    fund(&mut ctx, &seller.pubkey(), 5_000_000_000).await;
    fund(&mut ctx, &buyer.pubkey(), 5_000_000_000).await;

    let (config_pda, _) = find_config_pda();
    let init_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(config_pda, false),
            AccountMeta::new(ctx.payer.pubkey(), true),
            AccountMeta::new_readonly(oracle.pubkey(), false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_initialize_config(),
    };
    process_ix(&mut ctx, &[init_ix], &[]).await;

    let offer_id = [7u8; 32];
    let amount = 2_000_000u64;
    let clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let expires_at = clock.unix_timestamp + 10_000;

    let (escrow_pk, _) = escrow_pda(&seller.pubkey(), &offer_id);
    let (vault_pk, _) = vault_pda(&escrow_pk);

    let create_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new_readonly(config_pda, false),
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_create_escrow(offer_id, amount, expires_at),
    };
    process_ix(&mut ctx, &[create_ix], &[&seller]).await;

    let dep_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_with_offer_id("deposit", offer_id),
    };
    process_ix(&mut ctx, &[dep_ix], &[&buyer]).await;

    let vault = ctx
        .banks_client
        .get_account(vault_pk)
        .await
        .unwrap()
        .unwrap();
    assert!(vault.lamports >= amount + min_rent);

    let seller_pre = ctx
        .banks_client
        .get_account(seller.pubkey())
        .await
        .unwrap()
        .unwrap()
        .lamports;

    let rel_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), false),
            AccountMeta::new(buyer.pubkey(), true),
        ],
        data: ix_with_offer_id("release", offer_id),
    };
    process_ix(&mut ctx, &[rel_ix], &[&buyer]).await;

    let seller_post = ctx
        .banks_client
        .get_account(seller.pubkey())
        .await
        .unwrap()
        .unwrap()
        .lamports;
    assert_eq!(seller_post, seller_pre + amount);
}

#[tokio::test]
async fn seller_claims_after_timeout_when_not_disputed() {
    let mut ctx = setup_ctx().await;
    let oracle = Keypair::new();
    let seller = Keypair::new();
    let buyer = Keypair::new();
    fund(&mut ctx, &seller.pubkey(), 5_000_000_000).await;
    fund(&mut ctx, &buyer.pubkey(), 5_000_000_000).await;

    let (config_pda, _) = find_config_pda();
    let init_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(config_pda, false),
            AccountMeta::new(ctx.payer.pubkey(), true),
            AccountMeta::new_readonly(oracle.pubkey(), false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_initialize_config(),
    };
    process_ix(&mut ctx, &[init_ix], &[]).await;

    let offer_id = [9u8; 32];
    let amount = 1_500_000u64;
    let mut clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let expires_at = clock.unix_timestamp + 100;
    let (escrow_pk, _) = escrow_pda(&seller.pubkey(), &offer_id);
    let (vault_pk, _) = vault_pda(&escrow_pk);

    let create_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new_readonly(config_pda, false),
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_create_escrow(offer_id, amount, expires_at),
    };
    process_ix(&mut ctx, &[create_ix], &[&seller]).await;

    let dep_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_with_offer_id("deposit", offer_id),
    };
    process_ix(&mut ctx, &[dep_ix], &[&buyer]).await;

    clock.unix_timestamp = expires_at + 1;
    ctx.set_sysvar(&clock);

    let seller_pre = ctx
        .banks_client
        .get_account(seller.pubkey())
        .await
        .unwrap()
        .unwrap()
        .lamports;

    let claim_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), true),
        ],
        data: ix_with_offer_id("claim_timeout", offer_id),
    };
    process_ix(&mut ctx, &[claim_ix], &[&seller]).await;

    let seller_post = ctx
        .banks_client
        .get_account(seller.pubkey())
        .await
        .unwrap()
        .unwrap()
        .lamports;
    assert_eq!(seller_post, seller_pre + amount);
}

#[tokio::test]
async fn claim_timeout_fails_if_disputed() {
    let mut ctx = setup_ctx().await;
    let oracle = Keypair::new();
    let seller = Keypair::new();
    let buyer = Keypair::new();
    fund(&mut ctx, &seller.pubkey(), 5_000_000_000).await;
    fund(&mut ctx, &buyer.pubkey(), 5_000_000_000).await;

    let (config_pda, _) = find_config_pda();
    let init_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(config_pda, false),
            AccountMeta::new(ctx.payer.pubkey(), true),
            AccountMeta::new_readonly(oracle.pubkey(), false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_initialize_config(),
    };
    process_ix(&mut ctx, &[init_ix], &[]).await;

    let offer_id = [3u8; 32];
    let amount = 1_000_000u64;
    let mut clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let expires_at = clock.unix_timestamp + 200;
    let (escrow_pk, _) = escrow_pda(&seller.pubkey(), &offer_id);
    let (vault_pk, _) = vault_pda(&escrow_pk);

    let create_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new_readonly(config_pda, false),
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_create_escrow(offer_id, amount, expires_at),
    };
    process_ix(&mut ctx, &[create_ix], &[&seller]).await;

    let dep_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_with_offer_id("deposit", offer_id),
    };
    process_ix(&mut ctx, &[dep_ix], &[&buyer]).await;

    let dispute_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
        ],
        data: ix_with_offer_id("open_dispute", offer_id),
    };
    process_ix(&mut ctx, &[dispute_ix], &[&buyer]).await;

    clock.unix_timestamp = expires_at + 10_000;
    ctx.set_sysvar(&clock);

    let claim_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), true),
        ],
        data: ix_with_offer_id("claim_timeout", offer_id),
    };

    let blockhash = advance_blockhash(&mut ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[claim_ix],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &seller],
        blockhash,
    );
    let err = ctx.banks_client.process_transaction(tx).await;
    assert!(err.is_err(), "claim_timeout should fail when disputed");
}

#[tokio::test]
async fn oracle_refunds_buyer() {
    let mut ctx = setup_ctx().await;
    let oracle = Keypair::new();
    let seller = Keypair::new();
    let buyer = Keypair::new();
    fund(&mut ctx, &seller.pubkey(), 5_000_000_000).await;
    fund(&mut ctx, &buyer.pubkey(), 5_000_000_000).await;

    let (config_pda, _) = find_config_pda();
    let init_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(config_pda, false),
            AccountMeta::new(ctx.payer.pubkey(), true),
            AccountMeta::new_readonly(oracle.pubkey(), false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_initialize_config(),
    };
    process_ix(&mut ctx, &[init_ix], &[]).await;

    let offer_id = [1u8; 32];
    let amount = 800_000u64;
    let clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let expires_at = clock.unix_timestamp + 50_000;
    let (escrow_pk, _) = escrow_pda(&seller.pubkey(), &offer_id);
    let (vault_pk, _) = vault_pda(&escrow_pk);

    let create_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new_readonly(config_pda, false),
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_create_escrow(offer_id, amount, expires_at),
    };
    process_ix(&mut ctx, &[create_ix], &[&seller]).await;

    let dep_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_with_offer_id("deposit", offer_id),
    };
    process_ix(&mut ctx, &[dep_ix], &[&buyer]).await;

    let dispute_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
        ],
        data: ix_with_offer_id("open_dispute", offer_id),
    };
    process_ix(&mut ctx, &[dispute_ix], &[&buyer]).await;

    let buyer_pre = ctx
        .banks_client
        .get_account(buyer.pubkey())
        .await
        .unwrap()
        .unwrap()
        .lamports;

    let resolve_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new_readonly(config_pda, false),
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), false),
            AccountMeta::new(buyer.pubkey(), false),
            AccountMeta::new(oracle.pubkey(), true),
        ],
        data: ix_resolve_dispute(offer_id, EscrowResolution::RefundBuyer),
    };
    process_ix(&mut ctx, &[resolve_ix], &[&oracle]).await;

    let buyer_post = ctx
        .banks_client
        .get_account(buyer.pubkey())
        .await
        .unwrap()
        .unwrap()
        .lamports;
    assert_eq!(buyer_post, buyer_pre + amount);
}

#[tokio::test]
async fn second_deposit_fails() {
    let mut ctx = setup_ctx().await;
    let oracle = Keypair::new();
    let seller = Keypair::new();
    let buyer = Keypair::new();
    fund(&mut ctx, &seller.pubkey(), 5_000_000_000).await;
    fund(&mut ctx, &buyer.pubkey(), 5_000_000_000).await;

    let (config_pda, _) = find_config_pda();
    let init_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(config_pda, false),
            AccountMeta::new(ctx.payer.pubkey(), true),
            AccountMeta::new_readonly(oracle.pubkey(), false),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_initialize_config(),
    };
    process_ix(&mut ctx, &[init_ix], &[]).await;

    let offer_id = [5u8; 32];
    let amount = 500_000u64;
    let clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let expires_at = clock.unix_timestamp + 20_000;
    let (escrow_pk, _) = escrow_pda(&seller.pubkey(), &offer_id);
    let (vault_pk, _) = vault_pda(&escrow_pk);

    let create_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new_readonly(config_pda, false),
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(seller.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_create_escrow(offer_id, amount, expires_at),
    };
    process_ix(&mut ctx, &[create_ix], &[&seller]).await;

    let dep_ix = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_with_offer_id("deposit", offer_id),
    };
    process_ix(&mut ctx, &[dep_ix], &[&buyer]).await;

    let dep_ix_again = Instruction {
        program_id: ID,
        accounts: vec![
            AccountMeta::new(escrow_pk, false),
            AccountMeta::new(vault_pk, false),
            AccountMeta::new(buyer.pubkey(), true),
            AccountMeta::new_readonly(system_program::ID, false),
        ],
        data: ix_with_offer_id("deposit", offer_id),
    };
    let blockhash = advance_blockhash(&mut ctx).await;
    let tx = Transaction::new_signed_with_payer(
        &[dep_ix_again],
        Some(&ctx.payer.pubkey()),
        &[&ctx.payer, &buyer],
        blockhash,
    );
    let err = ctx.banks_client.process_transaction(tx).await;
    assert!(err.is_err());
}

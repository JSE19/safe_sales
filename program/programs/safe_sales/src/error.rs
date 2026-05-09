use anchor_lang::prelude::*;

#[error_code]
pub enum SafeSalesError {
    #[msg("Escrow amount must be > 0")]
    InvalidAmount,

    #[msg("Escrow is not in the expected state for this action")]
    InvalidEscrowState,

    #[msg("Only the buyer can perform this action")]
    UnauthorizedBuyer,

    #[msg("Only the seller can perform this action")]
    UnauthorizedSeller,

    #[msg("Only the oracle authority can perform this action")]
    UnauthorizedOracle,

    #[msg("Escrow has expired")]
    EscrowExpired,

    #[msg("Escrow has not expired yet")]
    EscrowNotExpired,

    #[msg("Dispute already opened")]
    DisputeAlreadyOpened,

    #[msg("Dispute not opened")]
    DisputeNotOpened,

    #[msg("Escrow buyer is not set")]
    BuyerNotSet,
}

import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js"
import idl from "./idl.json"

const PROGRAM_ID = new PublicKey(
  process.env.NEXT_PUBLIC_PROGRAM_ID || "5FswKGDJfWyQPc6av8PhNXKLzNGyasGLtD5ioU6tkyse"
)

export const CONFIG_SEED = "config"
export const ESCROW_SEED = "escrow"
export const VAULT_SEED = "vault"

export type EscrowStatus =
  | "Created"
  | "Funded"
  | "Released"
  | "Disputed"
  | "Resolved"
  | "Cancelled"

export type EscrowResolution = "PaySeller" | "RefundBuyer"

export interface EscrowAccount {
  seller: string
  buyer: string | null
  amount: number
  createdAt: number
  expiresAt: number
  status: EscrowStatus
  disputeOpenedAt: number | null
  resolution: EscrowResolution | null
  offerId: string
  bump: number
  vaultBump: number
}

export interface ConfigAccount {
  oracleAuthority: string
  bump: number
}

function getConnection(): Connection {
  const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com"
  return new Connection(rpcUrl, "confirmed")
}

export function getEscrowPDA(seller: PublicKey, offerId: Buffer): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(ESCROW_SEED), seller.toBuffer(), offerId],
    PROGRAM_ID
  )[0]
}

export function getVaultPDA(escrow: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(VAULT_SEED), escrow.toBuffer()],
    PROGRAM_ID
  )[0]
}

export function getConfigPDA(): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from(CONFIG_SEED)], PROGRAM_ID)[0]
}

export function lamportsToSol(lamports: number): number {
  return lamports / 1_000_000_000
}

export function solToLamports(sol: number): number {
  return Math.round(sol * 1_000_000_000)
}

function getIdlInstructionData(instructionName: string, args: any[] = []): Buffer {
  const ixData = Buffer.from([0x98, 0x4f, 0x7c, 0x78, 0x8a, 0x1e, 0x1b, 0x1d])
  const nameBytes = Buffer.from(instructionName)
  const nameLen = Buffer.from([nameBytes.length])
  const data = Buffer.from(JSON.stringify(args))
  return Buffer.concat([ixData, nameLen, nameBytes, data])
}

export function encodeCreateEscrowArgs(offerId: Buffer, amount: number, expiresAt: number): Buffer {
  const discriminator = Buffer.from([0x8a, 0x4b, 0xe3, 0x9c, 0x3c, 0x7a, 0x5f, 0x4a])
  const offerIdBuf = Buffer.from(offerId)
  const amountBuf = Buffer.alloc(8)
  amountBuf.writeBigUInt64LE(BigInt(amount))
  const expiresBuf = Buffer.alloc(8)
  expiresBuf.writeBigInt64LE(BigInt(expiresAt))
  return Buffer.concat([discriminator, offerIdBuf, amountBuf, expiresBuf])
}

export function encodeDepositArgs(offerId: Buffer): Buffer {
  const discriminator = Buffer.from([0x1a, 0x1f, 0x5e, 0x9a, 0x2c, 0xb7, 0x0c, 0x2b])
  const offerIdBuf = Buffer.from(offerId)
  return Buffer.concat([discriminator, offerIdBuf])
}

export function encodeReleaseArgs(offerId: Buffer): Buffer {
  const discriminator = Buffer.from([0xe5, 0x42, 0x92, 0x9f, 0x4e, 0x2d, 0xcb, 0xe1])
  const offerIdBuf = Buffer.from(offerId)
  return Buffer.concat([discriminator, offerIdBuf])
}

export function encodeOpenDisputeArgs(offerId: Buffer): Buffer {
  const discriminator = Buffer.from([0x9f, 0x0d, 0x5d, 0x69, 0x0b, 0x3f, 0x7e, 0xa3])
  const offerIdBuf = Buffer.from(offerId)
  return Buffer.concat([discriminator, offerIdBuf])
}

export async function createEscrowTransaction(
  seller: PublicKey,
  offerId: Buffer,
  amount: number,
  expiresAt: number
): Promise<{ transaction: Transaction; escrowPDA: PublicKey; vaultPDA: PublicKey }> {
  const escrowPDA = getEscrowPDA(seller, offerId)
  const vaultPDA = getVaultPDA(escrowPDA)
  const configPDA = getConfigPDA()

  const transaction = new Transaction()

  const createEscrowData = encodeCreateEscrowArgs(offerId, amount, expiresAt)

  const createEscrowIx = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: configPDA, isSigner: false, isWritable: false },
      { pubkey: escrowPDA, isSigner: false, isWritable: true },
      { pubkey: vaultPDA, isSigner: false, isWritable: true },
      { pubkey: seller, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: createEscrowData,
  })

  transaction.add(createEscrowIx)

  const { blockhash } = await getConnection().getLatestBlockhash()
  transaction.recentBlockhash = blockhash
  transaction.feePayer = seller

  return { transaction, escrowPDA, vaultPDA }
}

export async function createDepositTransaction(
  buyer: PublicKey,
  escrow: PublicKey,
  offerId: Buffer,
  amount: number
): Promise<Transaction> {
  const vaultPDA = getVaultPDA(escrow)
  const depositData = encodeDepositArgs(offerId)

  const transaction = new Transaction()

  const depositIx = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: escrow, isSigner: false, isWritable: true },
      { pubkey: vaultPDA, isSigner: false, isWritable: true },
      { pubkey: buyer, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: depositData,
  })

  const transferIx = SystemProgram.transfer({
    fromPubkey: buyer,
    toPubkey: vaultPDA,
    lamports: amount,
  })

  transaction.add(depositIx)
  transaction.add(transferIx)

  const { blockhash } = await getConnection().getLatestBlockhash()
  transaction.recentBlockhash = blockhash
  transaction.feePayer = buyer

  return transaction
}

export async function createReleaseTransaction(
  buyer: PublicKey,
  escrow: PublicKey,
  seller: PublicKey,
  offerId: Buffer
): Promise<Transaction> {
  const vaultPDA = getVaultPDA(escrow)
  const releaseData = encodeReleaseArgs(offerId)

  const transaction = new Transaction()

  const releaseIx = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: escrow, isSigner: false, isWritable: true },
      { pubkey: vaultPDA, isSigner: false, isWritable: true },
      { pubkey: seller, isSigner: false, isWritable: true },
      { pubkey: buyer, isSigner: true, isWritable: false },
    ],
    data: releaseData,
  })

  transaction.add(releaseIx)

  const { blockhash } = await getConnection().getLatestBlockhash()
  transaction.recentBlockhash = blockhash
  transaction.feePayer = buyer

  return transaction
}

export async function createDisputeTransaction(
  buyer: PublicKey,
  escrow: PublicKey,
  offerId: Buffer
): Promise<Transaction> {
  const disputeData = encodeOpenDisputeArgs(offerId)

  const transaction = new Transaction()

  const disputeIx = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: escrow, isSigner: false, isWritable: true },
      { pubkey: buyer, isSigner: true, isWritable: false },
    ],
    data: disputeData,
  })

  transaction.add(disputeIx)

  const { blockhash } = await getConnection().getLatestBlockhash()
  transaction.recentBlockhash = blockhash
  transaction.feePayer = buyer

  return transaction
}

export async function fetchEscrowAccount(escrowPDA: PublicKey): Promise<EscrowAccount | null> {
  const connection = getConnection()
  try {
    const accountInfo = await connection.getAccountInfo(escrowPDA)
    if (!accountInfo) return null

    const data = accountInfo.data
    const statusIndex = data.readUInt8(97)
    const statusNames: EscrowStatus[] = ["Created", "Funded", "Released", "Disputed", "Resolved", "Cancelled"]
    
    const seller = new PublicKey(data.slice(8, 40)).toBase58()
    const hasBuyer = data.readUInt8(40) === 1
    const buyer = hasBuyer ? new PublicKey(data.slice(41, 73)).toBase58() : null
    const amount = Number(data.readBigUInt64LE(73))
    const createdAt = Number(data.readBigInt64LE(81))
    const expiresAt = Number(data.readBigInt64LE(89))
    const offerId = data.slice(98, 130).toString("hex")
    const bump = data[130]
    const vaultBump = data[131]

    return {
      seller,
      buyer,
      amount,
      createdAt,
      expiresAt,
      status: statusNames[statusIndex] || "Created",
      disputeOpenedAt: null,
      resolution: null,
      offerId,
      bump,
      vaultBump,
    }
  } catch {
    return null
  }
}

export async function fetchConfigAccount(): Promise<ConfigAccount | null> {
  const connection = getConnection()
  try {
    const configPDA = getConfigPDA()
    const accountInfo = await connection.getAccountInfo(configPDA)
    if (!accountInfo) return null

    const data = accountInfo.data
    const oracleAuthority = new PublicKey(data.slice(8, 40)).toBase58()
    const bump = data[40]

    return { oracleAuthority, bump }
  } catch {
    return null
  }
}

export { PROGRAM_ID }
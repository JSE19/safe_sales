import "server-only"
import Database from "better-sqlite3"
import path from "path"

const dbPath = path.join(process.cwd(), "safe_sales.db")

let db: Database.Database | null = null

export function getDatabase(): Database.Database {
  if (!db) {
    db = new Database(dbPath)
    initializeDatabase(db)
  }
  return db
}

function initializeDatabase(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      name TEXT,
      google_id TEXT UNIQUE,
      wallet_pubkey TEXT UNIQUE,
      provider TEXT NOT NULL DEFAULT 'google',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS escrows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      offer_id TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      image_url TEXT,
      seller_id TEXT NOT NULL,
      escrow_pda TEXT NOT NULL,
      vault_pda TEXT NOT NULL,
      amount INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'created',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (seller_id) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_escrows_seller ON escrows(seller_id);
    CREATE INDEX IF NOT EXISTS idx_escrows_offer_id ON escrows(offer_id);
  `)
}
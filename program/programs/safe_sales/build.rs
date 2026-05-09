//! Copy `target/deploy/safe_sales.so` into `tests/fixtures/` when present so
//! `solana-program-test` can load the BPF with `add_program("safe_sales", ...)`.
use std::path::Path;

fn main() {
    let manifest_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    let deploy = manifest_dir.join("../../target/deploy/safe_sales.so");
    println!("cargo:rerun-if-changed={}", deploy.display());

    let fixtures = manifest_dir.join("tests/fixtures");
    let _ = std::fs::create_dir_all(&fixtures);
    let dst = fixtures.join("safe_sales.so");
    if deploy.exists() {
        let _ = std::fs::copy(&deploy, &dst);
    }
}

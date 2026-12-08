// Rebuild when a migration changes: `sqlx::migrate!` embeds the migrations in the binary
// at compile time, and Cargo doesn't know to look at that folder otherwise.
fn main() {
    println!("cargo:rerun-if-changed=migrations");
}

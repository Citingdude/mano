//! The SQLite database.

use std::str::FromStr;

use anyhow::Context;
use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};

/// Opens the database (creating the file if needed) and brings its tables up to date.
///
/// The location comes from MANO_DATABASE_URL, default `mano.db` in the working directory.
pub async fn connect() -> anyhow::Result<SqlitePool> {
    let url = std::env::var("MANO_DATABASE_URL").unwrap_or_else(|_| "sqlite:mano.db".into());

    let options = SqliteConnectOptions::from_str(&url)
        // `with_context` adds a readable line to the error if this fails; `?` then returns
        // the error from this function early. Together they replace a lot of `match`es.
        .with_context(|| format!("invalid MANO_DATABASE_URL: {url}"))?
        .create_if_missing(true)
        // Write-ahead logging: readers don't wait for writers
        .journal_mode(SqliteJournalMode::Wal)
        // SQLite ignores REFERENCES ... ON DELETE CASCADE unless this is on
        .foreign_keys(true);

    let pool = SqlitePoolOptions::new()
        .connect_with(options)
        .await
        .with_context(|| format!("could not open the database at {url}"))?;

    // The SQL files in migrations/ are compiled into the binary. Each runs once, in order;
    // sqlx records which ones ran in its own table.
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .context("could not run the database migrations")?;

    Ok(pool)
}

//! Mano backend: the API behind the shared calendar.
//!
//! `cargo run` starts the server. Other commands (see `cargo run -- --help`):
//! - `cargo run -- add-user glenn --name Glenn` adds a user (asks for the password)
//! - `cargo run -- set-password glenn` changes a password
//! - `cargo run -- openapi` prints the OpenAPI spec (the frontend's `pnpm generate:types`
//!   uses that)

// `mod x;` tells the compiler to include src/x.rs (or src/x/mod.rs) as the module `x`.
// Rust only compiles the files you declare like this; it doesn't scan the folder.
mod api;
mod auth;
mod dates;
mod db;
mod error;
mod state;

use std::net::SocketAddr;

use anyhow::{Context, bail};
use clap::{Parser, Subcommand};
use tracing_subscriber::EnvFilter;

use crate::state::AppState;

/// `#[derive(Parser)]` generates the command-line parsing from this struct at compile time.
/// The doc comments (`///`) become the `--help` text.
#[derive(Parser)]
#[command(version, about = "Mano backend")]
struct Cli {
    /// `Option` because the subcommand may be left out: then we start the server.
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Subcommand)]
enum Command {
    /// Start the HTTP server (the default)
    Serve,
    /// Print the OpenAPI spec as JSON to stdout
    Openapi,
    /// Add a user; asks for their password
    AddUser {
        /// Login name, lowercase (e.g. glenn). Also the person id in the calendar.
        id: String,
        /// Display name (e.g. Glenn)
        #[arg(long)]
        name: String,
    },
    /// Change a user's password; asks for the new one
    SetPassword {
        /// Login name
        id: String,
    },
}

/// `#[tokio::main]` turns `async fn main` into a normal `main` that starts the tokio runtime,
/// which runs our async code (handling many requests at once on a few threads).
///
/// Returning `anyhow::Result` means any error that reaches here (via `?`) is printed with
/// its context and the program exits with an error code.
#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let cli = Cli::parse();

    // `match` must handle every case, so adding a subcommand makes the compiler point here
    // until you handle it.
    match cli.command.unwrap_or(Command::Serve) {
        Command::Serve => serve().await,
        Command::Openapi => print_openapi(),
        Command::AddUser { id, name } => add_user(id, name).await,
        Command::SetPassword { id } => set_password(id).await,
    }
}

async fn serve() -> anyhow::Result<()> {
    // Logging. RUST_LOG controls how much, e.g. `RUST_LOG=debug cargo run`.
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    // Only listen on localhost by default: on the server, Caddy sits in front and handles HTTPS.
    let addr: SocketAddr = std::env::var("MANO_ADDR")
        .unwrap_or_else(|_| "127.0.0.1:3000".to_string())
        .parse()
        .context("MANO_ADDR must look like 127.0.0.1:3000")?;

    let state = AppState {
        db: db::connect().await?,
    };
    let app = api::app(state);

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .with_context(|| format!("could not listen on {addr}, is something else using it?"))?;
    tracing::info!("listening on http://{addr} (docs at http://{addr}/api/docs)");

    axum::serve(listener, app).await.context("server error")
}

fn print_openapi() -> anyhow::Result<()> {
    let spec = api::openapi();
    println!("{}", spec.to_pretty_json()?);
    Ok(())
}

async fn add_user(id: String, name: String) -> anyhow::Result<()> {
    // `bail!` returns an error right away, like `return Err(anyhow!(...))`
    let valid_id = !id.is_empty()
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    if !valid_id {
        bail!("the login name may only contain a-z, 0-9 and -");
    }

    let db = db::connect().await?;
    let password = ask_new_password()?;
    let hash = auth::hash_password(&password)?;

    sqlx::query("INSERT INTO users (id, name, password_hash, created_at) VALUES (?, ?, ?, ?)")
        .bind(&id)
        .bind(&name)
        .bind(&hash)
        .bind(auth::now())
        .execute(&db)
        .await
        .with_context(|| format!("could not add {id}, does the user already exist?"))?;

    println!("Added {name} ({id})");
    Ok(())
}

async fn set_password(id: String) -> anyhow::Result<()> {
    let db = db::connect().await?;
    let password = ask_new_password()?;
    let hash = auth::hash_password(&password)?;

    let result = sqlx::query("UPDATE users SET password_hash = ? WHERE id = ?")
        .bind(&hash)
        .bind(&id)
        .execute(&db)
        .await?;
    if result.rows_affected() == 0 {
        bail!("there is no user {id}");
    }

    // A new password should log out every device that knew the old one
    sqlx::query("DELETE FROM sessions WHERE user_id = ?")
        .bind(&id)
        .execute(&db)
        .await?;

    println!("Password changed for {id}; their devices are logged out");
    Ok(())
}

/// Asks for a password twice in the terminal, without showing what's typed.
fn ask_new_password() -> anyhow::Result<String> {
    let password = rpassword::prompt_password("Password: ")?;
    if password.chars().count() < 8 {
        bail!("use at least 8 characters");
    }
    if rpassword::prompt_password("Again: ")? != password {
        bail!("the passwords don't match");
    }
    Ok(password)
}

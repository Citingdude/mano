//! Passwords, sessions, and finding out who is making a request.

use std::time::{SystemTime, UNIX_EPOCH};

use argon2::Argon2;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use axum::extract::FromRequestParts;
use axum::http::request::Parts;
use axum_extra::extract::CookieJar;
use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::{FromRow, SqlitePool};
use utoipa::ToSchema;

use crate::error::AppError;
use crate::state::AppState;

/// Name of the cookie that holds the session token
pub const SESSION_COOKIE: &str = "mano_session";

/// How long a login lasts. Opening the app extends it (see the `me` endpoint), so in
/// practice you only log in again after this long without using the app.
pub const SESSION_DAYS: i64 = 90;

/// A logged-in user, as the API returns it
// `FromRow` lets sqlx fill this struct from a query result, matching columns by name.
#[derive(Serialize, ToSchema, FromRow)]
pub struct User {
    /// Login name, also the person id used in the calendar (e.g. "glenn")
    pub id: String,
    /// Display name
    pub name: String,
}

/// The current time in unix seconds, the format the database stores
pub fn now() -> i64 {
    // `as i64` converts the number; fine here, seconds won't overflow an i64.
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("the clock is before 1970")
        .as_secs() as i64
}

// ---- Passwords ----

/// Hashes a password with Argon2 and a fresh random salt, in the PHC string format
/// (`$argon2id$v=19$m=...$salt$hash`), so the parameters are stored with the hash.
pub fn hash_password(password: &str) -> anyhow::Result<String> {
    let hash = Argon2::default()
        .hash_password(password.as_bytes())
        // argon2's error type doesn't plug into anyhow by itself, so convert it by hand
        .map_err(|e| anyhow::anyhow!("could not hash the password: {e}"))?;
    Ok(hash.to_string())
}

/// Checks a password against a stored hash.
///
/// This is slow on purpose (tens of milliseconds), which is what makes guessing passwords
/// expensive. Call it from `spawn_blocking`, so it doesn't hold up other requests.
pub fn verify_password(password: &str, hash: &str) -> bool {
    Argon2::default()
        .verify_password(password.as_bytes(), hash)
        .is_ok()
}

// ---- Sessions ----

/// A new random session token: 32 random bytes as 64 hex characters.
fn new_token() -> String {
    // `rand::random` uses a cryptographically secure generator seeded by the OS.
    hex::encode(rand::random::<[u8; 32]>())
}

/// What we store instead of the token itself.
///
/// No salt or slow hash needed here (unlike passwords): the token is already 256 random
/// bits, so it can't be guessed, and a fast hash keeps every request cheap.
fn hash_token(token: &str) -> String {
    hex::encode(Sha256::digest(token.as_bytes()))
}

/// Starts a session for `user_id` and returns the token for the cookie.
pub async fn create_session(db: &SqlitePool, user_id: &str) -> anyhow::Result<String> {
    let token = new_token();
    let now = now();

    // Tidy up while we're here: drop sessions that have run out
    sqlx::query("DELETE FROM sessions WHERE expires_at <= ?")
        .bind(now)
        .execute(db)
        .await?;

    // `?` placeholders with `.bind(...)`: values never become part of the SQL text, which
    // rules out SQL injection.
    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    )
    .bind(hash_token(&token))
    .bind(user_id)
    .bind(now)
    .bind(now + SESSION_DAYS * 24 * 60 * 60)
    .execute(db)
    .await?;

    Ok(token)
}

/// Pushes a session's expiry back to a full `SESSION_DAYS` from now.
pub async fn extend_session(db: &SqlitePool, token: &str) -> anyhow::Result<()> {
    sqlx::query("UPDATE sessions SET expires_at = ? WHERE token_hash = ?")
        .bind(now() + SESSION_DAYS * 24 * 60 * 60)
        .bind(hash_token(token))
        .execute(db)
        .await?;
    Ok(())
}

/// Ends a session (logging out). Does nothing if it doesn't exist.
pub async fn delete_session(db: &SqlitePool, token: &str) -> anyhow::Result<()> {
    sqlx::query("DELETE FROM sessions WHERE token_hash = ?")
        .bind(hash_token(token))
        .execute(db)
        .await?;
    Ok(())
}

// ---- The current user ----

/// The user making the request, for handlers that need one.
///
/// Add `user: CurrentUser` to a handler's arguments and Axum runs the code below before
/// the handler. Without a valid session the request stops there with a 401, so the
/// handler never runs: protecting a route is just asking for this argument.
pub struct CurrentUser {
    pub user: User,
    /// The session token from the cookie
    pub token: String,
}

// An "extractor": Axum calls `from_request_parts` to build a handler argument from the
// request. `Json<T>`, `CookieJar` and `State<T>` are extractors too.
impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let jar = CookieJar::from_headers(&parts.headers);

        // `ok_or` turns "no cookie" (`None`) into an error, and `?` returns it.
        let token = jar
            .get(SESSION_COOKIE)
            .map(|cookie| cookie.value().to_string())
            .ok_or(AppError::Unauthorized)?;

        let user = sqlx::query_as::<_, User>(
            "SELECT users.id, users.name
             FROM sessions JOIN users ON users.id = sessions.user_id
             WHERE sessions.token_hash = ? AND sessions.expires_at > ?",
        )
        .bind(hash_token(&token))
        .bind(now())
        .fetch_optional(&state.db) // `Option<User>`: `None` when no row matched
        .await?
        .ok_or(AppError::Unauthorized)?;

        Ok(CurrentUser { user, token })
    }
}

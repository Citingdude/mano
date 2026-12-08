//! What every request handler can reach.

use sqlx::SqlitePool;

/// Shared state, handed to Axum with `.with_state(...)`.
///
/// `Clone` is required by Axum, which gives each request its own copy. That's cheap: a
/// `SqlitePool` is just a handle (a reference-counted pointer) to the same pool.
#[derive(Clone)]
pub struct AppState {
    pub db: SqlitePool,
}

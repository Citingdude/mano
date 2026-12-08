//! A simple endpoint to check that the server is up.

use axum::Json;
use serde::Serialize;
use utoipa::ToSchema;

// Note: `///` doc comments end up in the API docs, `//` comments stay in the code only.
//
// - `Serialize` (from serde) lets Axum turn this struct into JSON.
// - `ToSchema` (from utoipa) describes it in the OpenAPI spec, so it becomes a TypeScript type.
// - `rename_all = "camelCase"` makes the JSON use camelCase like the frontend does, while the
//   Rust code keeps snake_case. utoipa reads the same attribute, so the spec matches.

/// Whether the server is up, and which version is running
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HealthResponse {
    /// Always "ok" when the server answers
    status: String,
    /// The server version, from Cargo.toml
    server_version: String,
}

/// Check that the server is running
//
// The first `///` line becomes the endpoint's summary in the docs; further `///` lines would
// become its description.
#[utoipa::path(
    get,
    path = "/health",
    tag = "system",
    responses((status = 200, description = "The server is running", body = HealthResponse))
)]
pub async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        // `.to_string()` turns a `&str` (borrowed text) into a `String` (owned text), because
        // the struct must own its data.
        status: "ok".to_string(),
        // `env!` reads the value at compile time; Cargo sets this one from Cargo.toml.
        server_version: env!("CARGO_PKG_VERSION").to_string(),
    })
}

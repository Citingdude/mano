//! How failures become HTTP responses.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;
use utoipa::ToSchema;

/// Every error a handler can return. Handlers return `Result<T, AppError>`, and Axum calls
/// `into_response` below to turn the error into a response.
pub enum AppError {
    /// No valid session cookie
    Unauthorized,
    /// Login with a wrong username or password
    InvalidCredentials,
    /// Input that can't be used, with a message saying why
    BadRequest(String),
    /// Anything unexpected (database down, a bug, ...). Logged, never shown in detail.
    Internal(anyhow::Error),
}

/// The JSON body of every error response
#[derive(Serialize, ToSchema)]
pub struct ErrorBody {
    /// What went wrong, in English (meant for developers, not for showing in the app)
    message: String,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            AppError::Unauthorized => (StatusCode::UNAUTHORIZED, "Not logged in".to_string()),
            AppError::InvalidCredentials => (
                StatusCode::UNAUTHORIZED,
                "Wrong username or password".to_string(),
            ),
            AppError::BadRequest(message) => (StatusCode::BAD_REQUEST, message),
            AppError::Internal(error) => {
                // `{:#}` prints the error with its whole chain of context lines
                tracing::error!("{error:#}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "Something went wrong".to_string(),
                )
            }
        };
        (status, Json(ErrorBody { message })).into_response()
    }
}

/// Lets `?` turn any error (from sqlx, argon2, ...) into `AppError::Internal`.
///
/// This is a "blanket" implementation: it covers every type `E` that can become an
/// `anyhow::Error`. It's why `AppError` itself must not implement `std::error::Error`:
/// then it would also match `E` here and conflict with the built-in `From<T> for T`.
impl<E> From<E> for AppError
where
    E: Into<anyhow::Error>,
{
    fn from(error: E) -> Self {
        AppError::Internal(error.into())
    }
}

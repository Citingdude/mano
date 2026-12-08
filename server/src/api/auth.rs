//! Logging in and out.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use axum_extra::extract::CookieJar;
use axum_extra::extract::cookie::{Cookie, SameSite};
use serde::Deserialize;
use utoipa::ToSchema;

use crate::auth::{self, CurrentUser, SESSION_COOKIE, SESSION_DAYS, User};
use crate::error::{AppError, ErrorBody};
use crate::state::AppState;

/// Username and password
#[derive(Deserialize, ToSchema)]
pub struct LoginRequest {
    username: String,
    password: String,
}

/// The session cookie.
///
/// - `http_only`: JavaScript can't read it, so injected scripts can't steal the session.
/// - `same_site(Lax)`: other sites can't make requests that carry it (against CSRF).
/// - `secure`: only sent over HTTPS. Off in debug builds, so it works on http://localhost
///   in every browser; `cfg!(debug_assertions)` is true for `cargo run`, false for
///   `cargo build --release`.
fn session_cookie(token: String) -> Cookie<'static> {
    Cookie::build((SESSION_COOKIE, token))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(!cfg!(debug_assertions))
        .max_age(cookie::time::Duration::days(SESSION_DAYS))
        .build()
}

/// Log in
///
/// Sets the session cookie and returns the user.
#[utoipa::path(
    post,
    path = "/auth/login",
    tag = "auth",
    request_body = LoginRequest,
    responses(
        (status = 200, description = "Logged in", body = User),
        (status = 401, description = "Wrong username or password", body = ErrorBody),
    )
)]
pub async fn login(
    // Extractors: `State` gives our AppState, `CookieJar` the request's cookies, and
    // `Json` parses the body (answering 400/422 by itself when it doesn't fit LoginRequest).
    // The body extractor must come last, since it consumes the request.
    State(state): State<AppState>,
    jar: CookieJar,
    Json(body): Json<LoginRequest>,
) -> Result<(CookieJar, Json<User>), AppError> {
    let username = body.username.trim().to_lowercase();

    // `query_as` can also fill a plain tuple: here (name, password_hash).
    let row: Option<(String, String)> =
        sqlx::query_as("SELECT name, password_hash FROM users WHERE id = ?")
            .bind(&username)
            .fetch_optional(&state.db)
            .await?;

    // `let ... else`: take the value out of `Some`, or run the `else` block (which must leave
    // the function) when it's `None`.
    let Some((name, password_hash)) = row else {
        return Err(AppError::InvalidCredentials);
    };

    // Hashing is CPU-heavy: run it on tokio's thread pool for blocking work, so this thread
    // keeps serving other requests. `move` hands the closure ownership of what it uses.
    let password = body.password;
    let valid =
        tokio::task::spawn_blocking(move || auth::verify_password(&password, &password_hash))
            .await?;
    if !valid {
        return Err(AppError::InvalidCredentials);
    }

    let token = auth::create_session(&state.db, &username).await?;
    tracing::info!("{username} logged in");

    // Returning the jar with the cookie added makes Axum send a Set-Cookie header.
    Ok((
        jar.add(session_cookie(token)),
        Json(User { id: username, name }),
    ))
}

/// Log out
///
/// Ends the session and clears the cookie. Always succeeds, even without a session.
#[utoipa::path(
    post,
    path = "/auth/logout",
    tag = "auth",
    responses((status = 204, description = "Logged out"))
)]
pub async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
) -> Result<(CookieJar, StatusCode), AppError> {
    // `if let`: only runs when there is a cookie
    if let Some(cookie) = jar.get(SESSION_COOKIE) {
        auth::delete_session(&state.db, cookie.value()).await?;
    }
    // Removing must use the same path the cookie was set with
    let jar = jar.remove(Cookie::build(SESSION_COOKIE).path("/"));
    Ok((jar, StatusCode::NO_CONTENT))
}

/// The logged-in user
///
/// The app calls this when it opens, which also extends the session.
#[utoipa::path(
    get,
    path = "/auth/me",
    tag = "auth",
    security(("session" = [])),
    responses(
        (status = 200, description = "The logged-in user", body = User),
        (status = 401, description = "Not logged in", body = ErrorBody),
    )
)]
pub async fn me(
    State(state): State<AppState>,
    jar: CookieJar,
    // Asking for `CurrentUser` is what makes this route require a login
    current: CurrentUser,
) -> Result<(CookieJar, Json<User>), AppError> {
    auth::extend_session(&state.db, &current.token).await?;
    // Send the cookie again so the browser's expiry moves along with the database's
    Ok((jar.add(session_cookie(current.token)), Json(current.user)))
}

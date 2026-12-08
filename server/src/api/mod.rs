//! The HTTP API: routes, plus the OpenAPI spec generated from them.

// One file per area of the API
mod auth;
mod calendar;
mod health;

use axum::Router;
use utoipa::openapi::security::{ApiKey, ApiKeyValue, SecurityScheme};
use utoipa::{Modify, OpenApi};
use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;
use utoipa_scalar::{Scalar, Servable};

use crate::state::AppState;

/// The top of the OpenAPI spec: title, description and version. The paths and schemas are
/// added by the router below, so the docs can't drift from the actual routes.
#[derive(OpenApi)]
#[openapi(
    info(title = "Mano API", description = "Backend for Mano, our shared calendar"),
    modifiers(&SessionCookie)
)]
struct ApiDoc;

/// Describes the session cookie in the spec, so endpoints marked with
/// `security(("session" = []))` show that they need a login.
struct SessionCookie;

impl Modify for SessionCookie {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        // `get_or_insert_with`: use the existing components, or create them if there are none
        let components = openapi.components.get_or_insert_with(Default::default);
        components.add_security_scheme(
            "session",
            SecurityScheme::ApiKey(ApiKey::Cookie(ApiKeyValue::new(
                crate::auth::SESSION_COOKIE,
            ))),
        );
    }
}

/// All API routes, each registered in Axum *and* in the OpenAPI spec at once.
///
/// `routes!(...)` reads the `#[utoipa::path]` attribute on each handler to learn its method,
/// path and types. The `/api` prefix comes from `nest`. `<AppState>` says the handlers
/// expect our state; it's provided in `app` below.
fn api_router() -> OpenApiRouter<AppState> {
    let routes = OpenApiRouter::new()
        .routes(routes!(health::health))
        .routes(routes!(auth::login))
        .routes(routes!(auth::logout))
        .routes(routes!(auth::me))
        .routes(routes!(calendar::get_calendar))
        // Handlers on the same path go in one `routes!`
        .routes(routes!(calendar::set_shift, calendar::delete_shift))
        .routes(routes!(calendar::put_event, calendar::delete_event))
        .routes(routes!(calendar::import));

    let mut doc = ApiDoc::openapi();
    // utoipa copies the license from Cargo.toml, which has none: leave the field out.
    doc.info.license = None;

    OpenApiRouter::with_openapi(doc).nest("/api", routes)
}

/// The spec on its own, for `mano-server openapi`. Needs no database: the spec only
/// describes the routes.
pub fn openapi() -> utoipa::openapi::OpenApi {
    api_router().into_openapi()
}

/// The full Axum app: the API, plus the docs page and the raw spec.
pub fn app(state: AppState) -> Router {
    // `split_for_parts` gives back a plain Axum router and the finished spec.
    let (router, spec) = api_router().split_for_parts();

    router
        // Interactive docs in the browser
        .merge(Scalar::with_url("/api/docs", spec.clone()))
        // The raw spec, handy for other tools
        .route(
            "/api/openapi.json",
            // `move` hands ownership of `spec` to the closure, so it lives as long as the route.
            axum::routing::get(move || async move { axum::Json(spec) }),
        )
        // Hand the state to every handler that asks for it. This turns the
        // `Router<AppState>` into a `Router<()>`: one with nothing left to provide.
        .with_state(state)
}

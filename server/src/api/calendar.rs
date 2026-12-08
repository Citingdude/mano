//! The shared calendar: shifts and events (plans).
//!
//! Every endpoint asks for `CurrentUser`, so all of them need a login. Both users see and
//! change the same calendar.

use std::collections::{BTreeMap, HashSet};

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqliteConnection, SqlitePool};
use utoipa::{IntoParams, ToSchema};

use crate::auth::{self, CurrentUser};
use crate::dates::{Date, Time};
use crate::error::{AppError, ErrorBody};
use crate::state::AppState;

const MAX_TITLE_CHARS: usize = 200;

// ---- Types ----

/// A plan on a day
// `skip_serializing_if`: leave the field out of the JSON when it's `None`, matching the
// frontend's optional fields (`time?: string`). `default`: a missing field reads as `None`.
#[derive(Serialize, Deserialize, ToSchema, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct CalendarEvent {
    /// Made by the app, e.g. "mbx3k2a9f1"
    id: String,
    date: Date,
    title: String,
    /// No time means "some time that day"
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    time: Option<Time>,
    /// Whose plan it is; none means a shared plan
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    person_id: Option<String>,
}

/// An event's fields; the id is in the URL
#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct EventInput {
    date: Date,
    title: String,
    #[serde(default)]
    #[schema(nullable = false)]
    time: Option<Time>,
    #[serde(default)]
    #[schema(nullable = false)]
    person_id: Option<String>,
}

/// Everything in the calendar (or in the requested range)
#[derive(Serialize, ToSchema)]
pub struct CalendarData {
    /// Date → shift type id
    shifts: BTreeMap<Date, String>,
    /// Sorted by date, then time (untimed first)
    events: Vec<CalendarEvent>,
}

/// A day's shift
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Shift {
    date: Date,
    shift_type_id: String,
}

#[derive(Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SetShiftRequest {
    /// A shift type id from the app, e.g. "vroege"
    shift_type_id: String,
}

/// Limits the calendar to a range of dates; both ends are included and optional
#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct CalendarQuery {
    /// First date, e.g. 2026-12-01
    from: Option<Date>,
    /// Last date, e.g. 2026-12-31
    to: Option<Date>,
}

/// An export file from the app (the Exporteren menu item)
// The file also has `shiftTypes`: those live in the app, so serde ignores the field.
#[derive(Deserialize, ToSchema)]
pub struct ImportRequest {
    /// Must be 1
    version: u32,
    /// Date → shift type id
    shifts: BTreeMap<Date, String>,
    events: Vec<CalendarEvent>,
}

/// How much an import stored
#[derive(Serialize, ToSchema)]
pub struct ImportResult {
    shifts: usize,
    events: usize,
}

// ---- Checks ----

/// Ids made by the app: letters, digits, - and _
fn check_event_id(id: &str) -> Result<(), AppError> {
    let valid = (1..=64).contains(&id.len())
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if valid {
        Ok(())
    } else {
        Err(AppError::BadRequest(format!("not a valid event id: {id}")))
    }
}

fn check_shift_type_id(id: &str) -> Result<(), AppError> {
    let valid = (1..=32).contains(&id.len())
        && id
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    if valid {
        Ok(())
    } else {
        Err(AppError::BadRequest(format!(
            "not a valid shift type id: {id}"
        )))
    }
}

/// The ids of all users: the people an event can belong to
async fn person_ids(db: &SqlitePool) -> Result<HashSet<String>, AppError> {
    // `query_scalar`: each row is a single value. `collect` turns the Vec into a set.
    let ids: Vec<String> = sqlx::query_scalar("SELECT id FROM users")
        .fetch_all(db)
        .await?;
    Ok(ids.into_iter().collect())
}

/// Checks an event and tidies it up (trims the title), the way the app does.
///
/// Takes `event` by value and gives it back: the caller hands over ownership and gets the
/// cleaned-up event, with no copying.
fn validated(
    mut event: CalendarEvent,
    people: &HashSet<String>,
) -> Result<CalendarEvent, AppError> {
    check_event_id(&event.id)?;

    event.title = event.title.trim().to_string();
    if event.title.is_empty() {
        return Err(AppError::BadRequest("the title is empty".into()));
    }
    if event.title.chars().count() > MAX_TITLE_CHARS {
        return Err(AppError::BadRequest(format!(
            "the title is longer than {MAX_TITLE_CHARS} characters"
        )));
    }

    // `if let Some(x) = &...`: only check when there is a person; `&` borrows instead of
    // moving the value out of `event`.
    if let Some(person) = &event.person_id
        && !people.contains(person)
    {
        return Err(AppError::BadRequest(format!("there is no user {person}")));
    }
    Ok(event)
}

// ---- Database ----
//
// These take a `&mut SqliteConnection`, so they work both on their own and inside a
// transaction (the import saves many rows in one).

/// Creates the event, or replaces it when the id exists (an "upsert")
async fn save_event(
    conn: &mut SqliteConnection,
    event: &CalendarEvent,
    user_id: &str,
) -> Result<(), AppError> {
    let now = auth::now();
    // `excluded.x` is the value we tried to insert. created_at/created_by aren't in the
    // UPDATE, so they keep their first value.
    sqlx::query(
        "INSERT INTO events
             (id, date, title, time, person_id, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
             date = excluded.date,
             title = excluded.title,
             time = excluded.time,
             person_id = excluded.person_id,
             updated_at = excluded.updated_at,
             updated_by = excluded.updated_by",
    )
    .bind(&event.id)
    .bind(&event.date)
    .bind(&event.title)
    .bind(&event.time)
    .bind(&event.person_id)
    .bind(now)
    .bind(user_id)
    .bind(now)
    .bind(user_id)
    .execute(conn)
    .await?;
    Ok(())
}

/// Sets a day's shift, replacing the one that was there
async fn save_shift(
    conn: &mut SqliteConnection,
    date: &Date,
    shift_type_id: &str,
    user_id: &str,
) -> Result<(), AppError> {
    sqlx::query(
        "INSERT INTO shifts (date, shift_type_id, updated_at, updated_by) VALUES (?, ?, ?, ?)
         ON CONFLICT (date) DO UPDATE SET
             shift_type_id = excluded.shift_type_id,
             updated_at = excluded.updated_at,
             updated_by = excluded.updated_by",
    )
    .bind(date)
    .bind(shift_type_id)
    .bind(auth::now())
    .bind(user_id)
    .execute(conn)
    .await?;
    Ok(())
}

// ---- Endpoints ----

/// Get the calendar
///
/// Shifts and events, optionally limited to a range of dates.
#[utoipa::path(
    get,
    path = "/calendar",
    tag = "calendar",
    params(CalendarQuery),
    security(("session" = [])),
    responses(
        (status = 200, description = "The calendar", body = CalendarData),
        (status = 401, description = "Not logged in", body = ErrorBody),
    )
)]
pub async fn get_calendar(
    State(state): State<AppState>,
    _current: CurrentUser, // unused, but its presence requires a login
    Query(range): Query<CalendarQuery>,
) -> Result<Json<CalendarData>, AppError> {
    // `?1`/`?2` name the bound values, so each can appear twice. A NULL (missing) end of
    // the range makes its condition true.
    let shifts: Vec<(Date, String)> = sqlx::query_as(
        "SELECT date, shift_type_id FROM shifts
         WHERE (?1 IS NULL OR date >= ?1) AND (?2 IS NULL OR date <= ?2)",
    )
    .bind(&range.from)
    .bind(&range.to)
    .fetch_all(&state.db)
    .await?;

    let events: Vec<CalendarEvent> = sqlx::query_as(
        "SELECT id, date, title, time, person_id FROM events
         WHERE (?1 IS NULL OR date >= ?1) AND (?2 IS NULL OR date <= ?2)
         ORDER BY date, coalesce(time, ''), created_at",
    )
    .bind(&range.from)
    .bind(&range.to)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(CalendarData {
        // A Vec of (key, value) pairs collects straight into a map
        shifts: shifts.into_iter().collect(),
        events,
    }))
}

/// Set a day's shift
#[utoipa::path(
    put,
    path = "/shifts/{date}",
    tag = "calendar",
    params(("date" = Date, Path, description = "The day")),
    request_body = SetShiftRequest,
    security(("session" = [])),
    responses(
        (status = 200, description = "Saved", body = Shift),
        (status = 400, description = "Invalid date or shift type", body = ErrorBody),
        (status = 401, description = "Not logged in", body = ErrorBody),
    )
)]
pub async fn set_shift(
    State(state): State<AppState>,
    current: CurrentUser,
    Path(date): Path<Date>,
    Json(body): Json<SetShiftRequest>,
) -> Result<Json<Shift>, AppError> {
    check_shift_type_id(&body.shift_type_id)?;

    // Borrow one connection from the pool for the helper
    let mut conn = state.db.acquire().await?;
    save_shift(&mut conn, &date, &body.shift_type_id, &current.user.id).await?;

    Ok(Json(Shift {
        date,
        shift_type_id: body.shift_type_id,
    }))
}

/// Clear a day's shift
///
/// Succeeds when the day has no shift too, so it's safe to repeat.
#[utoipa::path(
    delete,
    path = "/shifts/{date}",
    tag = "calendar",
    params(("date" = Date, Path, description = "The day")),
    security(("session" = [])),
    responses(
        (status = 204, description = "Cleared"),
        (status = 401, description = "Not logged in", body = ErrorBody),
    )
)]
pub async fn delete_shift(
    State(state): State<AppState>,
    _current: CurrentUser,
    Path(date): Path<Date>,
) -> Result<StatusCode, AppError> {
    sqlx::query("DELETE FROM shifts WHERE date = ?")
        .bind(&date)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Save an event
///
/// Creates the event, or replaces it if the id exists. The app makes the id, so it can
/// show the event right away and safely retry, and undo puts a removed event back.
#[utoipa::path(
    put,
    path = "/events/{id}",
    tag = "calendar",
    params(("id" = String, Path, description = "The event id")),
    request_body = EventInput,
    security(("session" = [])),
    responses(
        (status = 200, description = "Saved; the title comes back trimmed", body = CalendarEvent),
        (status = 400, description = "Invalid event", body = ErrorBody),
        (status = 401, description = "Not logged in", body = ErrorBody),
    )
)]
pub async fn put_event(
    State(state): State<AppState>,
    current: CurrentUser,
    Path(id): Path<String>,
    Json(input): Json<EventInput>,
) -> Result<Json<CalendarEvent>, AppError> {
    let event = CalendarEvent {
        id,
        date: input.date,
        title: input.title,
        time: input.time,
        person_id: input.person_id,
    };
    let event = validated(event, &person_ids(&state.db).await?)?;

    let mut conn = state.db.acquire().await?;
    save_event(&mut conn, &event, &current.user.id).await?;

    Ok(Json(event))
}

/// Remove an event
///
/// Succeeds when the event doesn't exist too, so it's safe to repeat.
#[utoipa::path(
    delete,
    path = "/events/{id}",
    tag = "calendar",
    params(("id" = String, Path, description = "The event id")),
    security(("session" = [])),
    responses(
        (status = 204, description = "Removed"),
        (status = 401, description = "Not logged in", body = ErrorBody),
    )
)]
pub async fn delete_event(
    State(state): State<AppState>,
    _current: CurrentUser,
    Path(id): Path<String>,
) -> Result<StatusCode, AppError> {
    sqlx::query("DELETE FROM events WHERE id = ?")
        .bind(&id)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Import an export file
///
/// Merges it into the calendar the way the app does: on the same day the file's shift
/// wins, events are combined by id, nothing is deleted. All or nothing: when one item is
/// invalid, nothing is stored.
#[utoipa::path(
    post,
    path = "/import",
    tag = "calendar",
    request_body = ImportRequest,
    security(("session" = [])),
    responses(
        (status = 200, description = "Imported", body = ImportResult),
        (status = 400, description = "Invalid file; nothing was stored", body = ErrorBody),
        (status = 401, description = "Not logged in", body = ErrorBody),
    )
)]
pub async fn import(
    State(state): State<AppState>,
    current: CurrentUser,
    Json(file): Json<ImportRequest>,
) -> Result<Json<ImportResult>, AppError> {
    if file.version != 1 {
        return Err(AppError::BadRequest(format!(
            "unknown export version {}",
            file.version
        )));
    }

    // Check everything before storing anything
    for type_id in file.shifts.values() {
        check_shift_type_id(type_id)?;
    }
    let people = person_ids(&state.db).await?;
    let events = file
        .events
        .into_iter()
        .map(|event| validated(event, &people))
        // Collecting `Result`s into a `Result<Vec<_>, _>` stops at the first error
        .collect::<Result<Vec<_>, _>>()?;

    // A transaction: either every row is saved, or (on an error, when `tx` is dropped
    // without `commit`) none are. It's also much faster than separate writes.
    let mut tx = state.db.begin().await?;
    for (date, type_id) in &file.shifts {
        save_shift(&mut tx, date, type_id, &current.user.id).await?;
    }
    for event in &events {
        save_event(&mut tx, event, &current.user.id).await?;
    }
    tx.commit().await?;

    tracing::info!(
        "{} imported {} shifts and {} events",
        current.user.id,
        file.shifts.len(),
        events.len()
    );
    Ok(Json(ImportResult {
        shifts: file.shifts.len(),
        events: events.len(),
    }))
}

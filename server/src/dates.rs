//! Calendar dates and times of day, as validated types.
//!
//! "Parse, don't validate": a `Date` can only be created from a valid date string, so any
//! function that receives a `Date` knows it's valid without checking again. serde uses
//! the `TryFrom` below while reading JSON, path segments and query strings, so a request
//! with a bad date is rejected before our handler code even runs.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// A calendar date, `YYYY-MM-DD`
// - `serde(try_from = "String")`: read a String, then convert it with our `TryFrom`.
//   Serializing needs nothing special: serde writes a one-field struct as its inner value.
// - `sqlx(transparent)`: store and read it as its inner String.
// - The derives on the first line add comparing, sorting, cloning and `{:?}` printing.
#[derive(
    Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, sqlx::Type, ToSchema,
)]
#[serde(try_from = "String")]
#[sqlx(transparent)]
#[schema(value_type = String, format = Date, example = "2026-12-24")]
pub struct Date(String);

/// A time of day, `HH:MM` (24-hour)
#[derive(
    Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, sqlx::Type, ToSchema,
)]
#[serde(try_from = "String")]
#[sqlx(transparent)]
#[schema(value_type = String, pattern = r"^\d{2}:\d{2}$", example = "18:30")]
pub struct Time(String);

impl TryFrom<String> for Date {
    type Error = String;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        if is_valid_date(&value) {
            Ok(Date(value))
        } else {
            Err(format!("not a valid date (YYYY-MM-DD): {value}"))
        }
    }
}

impl TryFrom<String> for Time {
    type Error = String;

    fn try_from(value: String) -> Result<Self, Self::Error> {
        if is_valid_time(&value) {
            Ok(Time(value))
        } else {
            Err(format!("not a valid time (HH:MM): {value}"))
        }
    }
}

/// Reads exactly the digits in `s` as a number; `None` if anything else is in there.
fn number(s: &str) -> Option<u32> {
    // `parse` alone would accept "+1"; we want digits only.
    if !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()) {
        s.parse().ok()
    } else {
        None
    }
}

fn is_leap_year(year: u32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
}

fn is_valid_date(s: &str) -> bool {
    // `split` gives an iterator; `collect` gathers it into a Vec of the three parts.
    let parts: Vec<&str> = s.split('-').collect();
    // A slice pattern: matches only when there are exactly three parts of these lengths.
    let [y, m, d] = parts[..] else {
        return false;
    };
    if y.len() != 4 || m.len() != 2 || d.len() != 2 {
        return false;
    }
    // `let (Some(..), ..) = .. else`: all three must be numbers.
    let (Some(year), Some(month), Some(day)) = (number(y), number(m), number(d)) else {
        return false;
    };

    let days_in_month = match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if is_leap_year(year) => 29,
        2 => 28,
        _ => return false, // month 0 or 13+
    };
    (1..=days_in_month).contains(&day)
}

fn is_valid_time(s: &str) -> bool {
    let Some((h, m)) = s.split_once(':') else {
        return false;
    };
    match (h.len(), m.len(), number(h), number(m)) {
        (2, 2, Some(hour), Some(minute)) => hour < 24 && minute < 60,
        _ => false,
    }
}

// Unit tests: compiled only for `cargo test`, thanks to `#[cfg(test)]`.
// Run them with `cargo test` in server/.
#[cfg(test)]
mod tests {
    // Everything from the module above, including private functions
    use super::*;

    #[test]
    fn accepts_valid_dates() {
        assert!(is_valid_date("2026-12-08"));
        assert!(is_valid_date("2026-01-31"));
        assert!(is_valid_date("2028-02-29")); // leap year
        assert!(is_valid_date("2000-02-29")); // divisible by 400: leap year
    }

    #[test]
    fn rejects_invalid_dates() {
        assert!(!is_valid_date("2026-02-29")); // not a leap year
        assert!(!is_valid_date("1900-02-29")); // divisible by 100: not a leap year
        assert!(!is_valid_date("2026-04-31"));
        assert!(!is_valid_date("2026-13-01"));
        assert!(!is_valid_date("2026-00-10"));
        assert!(!is_valid_date("2026-12-00"));
        assert!(!is_valid_date("2026-1-08"));
        assert!(!is_valid_date("2026-12-08T10:00"));
        assert!(!is_valid_date("+026-12-08"));
        assert!(!is_valid_date(""));
    }

    #[test]
    fn accepts_valid_times() {
        assert!(is_valid_time("00:00"));
        assert!(is_valid_time("09:05"));
        assert!(is_valid_time("23:59"));
    }

    #[test]
    fn rejects_invalid_times() {
        assert!(!is_valid_time("24:00"));
        assert!(!is_valid_time("12:60"));
        assert!(!is_valid_time("9:05"));
        assert!(!is_valid_time("09:05:00"));
        assert!(!is_valid_time("0905"));
        assert!(!is_valid_time(""));
    }

    #[test]
    fn deserializing_checks_the_value() {
        // serde_json goes through our TryFrom
        assert!(serde_json::from_str::<Date>(r#""2026-12-08""#).is_ok());
        assert!(serde_json::from_str::<Date>(r#""2026-02-30""#).is_err());
        assert!(serde_json::from_str::<Time>(r#""25:00""#).is_err());
    }
}

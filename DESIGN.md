# PostHog Dashboard Design

Use the Linear Precision layout in a 380 DIP solid flyout. The 50 DIP toolbar pairs the product mark with four keyboard-accessible period segments and 30 DIP actions. A 16 DIP inset frames the primary count, comparison and live status. Plot the actual hourly or daily buckets against a time axis and dashed grid. Reserve the chart and headline slots during loading.

Use [PostHog’s vermilion and orange logo stops](https://brand.posthog.com/logo/posthog-logomark.svg) for the chart and product mark (light `#d63600`, dark `#ff9500`). Keep the canvas neutral, with a one-pixel divider and 6 DIP corners on interactive rows. Re-evaluate colors when the system appearance changes.

Show users and events above the two-series chart. Switch between the three ranking tabs and Metrics without new requests. The bars compare counts with the first row. The API returns no per-row history. Select a row for its full name and exact count. The footer opens the configured project.

Use the product accent for keyboard focus, input carets, selections and enabled switches. A 34 × 20 DIP switch moves its 14 DIP thumb between two fixed positions. Settings use 26 DIP segments and 30 DIP fields and actions. Keep native keyboard handling, accessible names and error associations. Hover, press and disabled states preserve control geometry.

Square widgets stack the headline, trend and live count. Wide widgets place the trend beside the headline. Windows uses the wide layout for small cards and the square layout for medium cards. Large cards add metric comparisons and up to three ranked rows. Keep the original time buckets across all families.

PostHog monitors product analytics, events, and live users from a [PostHog](https://posthog.com/) Cloud or self-hosted project via the HogQL Query API.

## Capabilities

- **Menu bar / tray**: Displays active users from the last 5 minutes beside the monochrome PostHog logomark, with quick actions to open the panel or refresh.
- **Panel**: Switch between `24H`, `7D`, `30D`, and `90D` ranges (`Cmd/Ctrl+1`–`4`, `Cmd/Ctrl+R` to refresh, `Cmd/Ctrl+,` for settings, `Escape` to return); inspect Users, Sessions, Pageviews, Events, Views per session, and Events per user with period-over-period deltas; explore the timezone-aligned hourly/daily bar chart and top Events, Pages, and Referrers.
- **Live user alerts**: Polls live active users every minute and optionally delivers a silent system notification once when active users rise above a user-configured threshold (resetting after count falls back to or below the threshold); clicking the notification opens the panel.
- **System widgets**: Small, medium, and large widgets reuse the panel's selected period, live count, headline metrics, trend chart, and top pages across macOS, Windows, and Linux without extra service requests.
- **Notch**: Compact, minimal, and expanded views display the PostHog logomark, live user count, headline metrics, and trend chart.
- **Localization**: Follows `app.locale` (with `navigator.languages` fallback) in English, Simplified Chinese, Traditional Chinese, Japanese, and Korean.

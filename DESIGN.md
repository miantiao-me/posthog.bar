# PostHog Dashboard Design

PostHog monitors product analytics, events, and live users from a [PostHog](https://posthog.com/) Cloud or self-hosted project via the HogQL Query API.

## Capabilities

- **Menu bar / tray**: Displays active users from the last 5 minutes beside the monochrome PostHog logomark, with quick actions to open the panel or refresh.
- **Panel**: Switch between `24H`, `7D`, `30D`, and `90D` ranges (`Cmd/Ctrl+1`–`4`, `Cmd/Ctrl+R` to refresh, `Cmd/Ctrl+,` for settings, `Escape` to return); inspect Users, Sessions, Pageviews, Events, Views per session, and Events per user with period-over-period deltas; explore the timezone-aligned hourly/daily bar chart and top Events, Pages, and Referrers.
- **Live user alerts**: Polls live active users every minute and optionally delivers a silent system notification once when active users rise above a user-configured threshold (resetting after count falls back to or below the threshold); clicking the notification opens the panel.
- **System widgets**: Small, medium, and large widgets reuse the panel's selected period, live count, headline metrics, trend chart, and top pages across macOS, Windows, and Linux without extra service requests.
- **Notch**: Compact, minimal, and expanded views display the PostHog logomark, live user count, headline metrics, and trend chart.
- **Localization**: Follows `app.locale` (with `navigator.languages` fallback) in English, Simplified Chinese, Traditional Chinese, Japanese, and Korean.

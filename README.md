English | [简体中文](README.zh-CN.md)

# PostHog for Metrix.Bar

Track [PostHog](https://posthog.com/) product analytics, live active users, events, and top pages right from your menu bar, notch, and desktop widgets in [Metrix.Bar](https://metrix.bar/).

|                                                                                                                      Panel                                                                                                                      |                                                                                                                      Widget (Large)                                                                                                                      |                       Notch                       |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/overview-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/overview-light.webp" /><img alt="PostHog panel" src="docs/overview-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/widget-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/widget-light.webp" /><img alt="PostHog large desktop widget" src="docs/widget-light.webp" /></picture> | <img alt="PostHog notch" src="docs/notch.webp" /> |

## What You Can Do

- **Keep live users and a 24h sparkline in your menu bar**: View users active in the last 5 minutes alongside an optional 24-hour user sparkline right in the menu bar (switch between **Count + 24h sparkline** and **Count only** in panel settings), or open the panel and refresh from the tray menu.
- **Inspect product metrics and trends**: Switch across `24H`, `7D`, `30D`, and `90D` (`Cmd/Ctrl+1`–`4`, `Cmd/Ctrl+R` to refresh), compare Users, Sessions, Pageviews, Events, Views per session, and Events per user against the previous period, and browse timezone-aligned hourly or daily charts alongside top Events, Pages, and Referrers. Open as a wide window or fullscreen for a two-column layout.
- **Get quiet live traffic alerts and Notch spike pills**: Set a live user threshold in panel settings to receive a silent desktop notification once when active users rise above it, show a Notch spike activity pill on macOS and Windows, and optionally auto-expand the Notch when a spike arrives. Click the notification or spike banner to jump straight to your stats.
- **Pin desktop widgets**: Add small, medium, or large widgets on macOS, Windows, or Linux that show snapshot summaries of your selected period, live user count, metrics, trend chart, and top pages.

## Install & Connect

1. Requires **Metrix.Bar 0.4.7+**. Download [posthog.bar](dist/posthog.bar?raw=1) and import it into [Metrix.Bar](https://metrix.bar/).
2. Open the dashboard settings in Metrix.Bar and enter:
   - **Host**: `https://us.posthog.com`, `https://eu.posthog.com`, or your self-hosted `http://` / `https://` PostHog URL.
   - **Project ID**: Your numeric ID from Project Settings → [Variables](https://us.posthog.com/settings/project#variables).
   - **Personal API Key**: A personal API key with `query` read permission from [User Settings → Personal API keys](https://us.posthog.com/settings/user-api-keys) (stored securely in your OS Keychain).

## Settings

| Setting              | Default                  | What it controls                                                     |
| -------------------- | ------------------------ | -------------------------------------------------------------------- |
| **Host**             | `https://us.posthog.com` | PostHog US/EU Cloud or self-hosted deployment URL                    |
| **Project ID**       | _Required_               | Numeric project ID from Project Settings → Variables                 |
| **Personal API Key** | _Required_               | Personal API key with `query` read access stored in your OS Keychain |

## Privacy & Permissions

- **API key stays local**: Your personal API key is kept in your OS Keychain, sent only to your configured **Host**, and redacted from server error messages.
- **Network access**: Connects only to your configured **Host** (for PostHog HogQL queries) and `https://esm.sh` (to load pinned open-source runtime UI libraries).
- **Notifications**: Sends optional silent desktop notifications only when you enable live user alerts and active users rise above your threshold.
- **Local preferences**: Remembers your selected time range, menu bar style, Notch spike preferences, and alert threshold locally on your device.

## License

[Apache-2.0](LICENSE).

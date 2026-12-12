import { count, percent } from "../src/format.ts";
import assert from "node:assert/strict";
import { beforeEach, test, vi } from "vite-plus/test";
import type { TreeNode } from "../src/bridge.ts";
import { event, render, scheduled } from "../src/index.ts";
import { notifyDraft, notifyError, patchCfg } from "../src/state.ts";

const media = vi.hoisted(() => {
  const query = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => query);
  return query;
});

function collectText(node: TreeNode | string | null | undefined): string {
  if (!node) return "";
  if (typeof node === "string") return node;
  return node.children.map((child) => collectText(child)).join(" ");
}

function findNode(
  node: TreeNode | string | null | undefined,
  predicate: (n: TreeNode) => boolean,
): TreeNode | null {
  if (!node || typeof node === "string") return null;
  if (predicate(node)) return node;
  for (const child of node.children) {
    const found = findNode(child, predicate);
    if (found) return found;
  }
  return null;
}

interface HostOptions {
  secret?: string;
  locale?: string;
  caniuseLocale?: boolean;
  navigatorLanguages?: string[];
  platform?: string;
  timeZone?: string;
  notchMode?: string;
}

interface NotificationRecord {
  title: string;
  options?: NotificationOptions;
}

function setupHost(options: HostOptions = {}) {
  const storage = new Map<string, string>();
  const notifications: NotificationRecord[] = [];
  let notchMode = options.notchMode ?? "compact";
  let platform = options.platform ?? "darwin";

  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });

  vi.stubGlobal("navigator", {
    languages: options.navigatorLanguages ?? ["en-US"],
    language: (options.navigatorLanguages ?? ["en-US"])[0] ?? "en-US",
  });

  class MockNotification {
    constructor(title: string, opts?: NotificationOptions) {
      notifications.push({ title, options: opts });
    }
  }
  vi.stubGlobal("Notification", MockNotification);

  const invalidate = vi.fn();
  const openURL = vi.fn();
  const togglePanel = vi.fn();
  const panelOpen = vi.fn(async () => {});
  const system = vi.fn(async () => options.locale ?? "en-US");

  vi.stubGlobal("$metrix", {
    get platform() {
      return platform;
    },
    timeZone: options.timeZone ?? "UTC",
    panel: { open: panelOpen },
    secret: (name: string) => (name === "apiKey" ? (options.secret ?? "") : ""),
    invalidate,
    openURL,
    togglePanel,
    outputs: () => ({ notch: notchMode }),
    caniuse: async (cap: string) => cap === "app.locale" && options.caniuseLocale !== false,
    system,
  });

  return {
    storage,
    notifications,
    system,
    openURL,
    togglePanel,
    panelOpen,
    setNotchMode: (mode: string) => {
      notchMode = mode;
    },
    setPlatform: (next: string) => {
      platform = next;
    },
  };
}

function mockPostHogFetch(
  options: {
    live?: number;
    queries?: Array<{ name: string; sql: string; url: string; auth: string | null }>;
  } = {},
) {
  const queries = options.queries ?? [];
  let live = options.live ?? 12;
  const nowSec = Math.floor(Date.now() / 1000);
  const hourSec = nowSec - (nowSec % 3600);

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        name?: string;
        query?: { kind?: string; query?: string };
      };
      const name = body.name ?? "";
      const sql = body.query?.query ?? "";
      assert.equal(body.query?.kind, "HogQLQuery");
      queries.push({ name, sql, url, auth: headers.get("Authorization") });

      if (name === "metrixbar totals") {
        return new Response(
          JSON.stringify({ results: [[1200, 1800, 5400, 14400, 1000, 1500, 4500, 12000, live]] }),
          { status: 200 },
        );
      }
      if (name === "metrixbar live") {
        return new Response(JSON.stringify({ results: [[live]] }), { status: 200 });
      }
      if (name === "metrixbar series") {
        return new Response(JSON.stringify({ results: [[hourSec, 150, 420]] }), { status: 200 });
      }
      if (name === "metrixbar events") {
        return new Response(
          JSON.stringify({
            results: [
              ["$pageview", 5400],
              ["signup_clicked", 310],
            ],
          }),
          { status: 200 },
        );
      }
      if (name === "metrixbar pages") {
        return new Response(
          JSON.stringify({
            results: [
              ["/pricing", 2100],
              ["/docs", 1450],
            ],
          }),
          { status: 200 },
        );
      }
      if (name === "metrixbar referrers") {
        return new Response(
          JSON.stringify({
            results: [
              ["$direct", 680],
              ["www.github.com", 420],
            ],
          }),
          { status: 200 },
        );
      }
      throw new Error(`unexpected HogQL query: ${name}`);
    }),
  );

  return {
    queries,
    setLive: (next: number) => {
      live = next;
    },
  };
}

beforeEach(async () => {
  setupHost();
  patchCfg({ range: 0, notifyEnabled: false, notifyThreshold: 100 });
  notifyDraft.value = "100";
  notifyError.value = "";
  await event("lifecycle", { type: "start" });
  render({ inputs: {} });
});

test("renders connect state, follows app.locale, and falls back to navigator.languages", async () => {
  const host = setupHost({ locale: "zh-Hans" });
  await event("lifecycle", { type: "start" });
  const zhView = render({ inputs: { host: "https://us.posthog.com", projectId: "42" } });
  assert.match(collectText(zhView.panel), /连接 PostHog/);
  assert.ok(
    findNode(zhView.panel, (n) => n.type === "Icon" && typeof n.props.svg === "string"),
    "expected inline PostHog BRAND mark on connect page",
  );

  host.system.mockResolvedValue("en-US");
  await event("lifecycle", { type: "start" });
  const enView = render({ inputs: { host: "https://us.posthog.com", projectId: "42" } });
  assert.match(collectText(enView.panel), /Connect to PostHog/);

  setupHost({ caniuseLocale: false, navigatorLanguages: ["zh-TW"] });
  await event("lifecycle", { type: "start" });
  const twView = render({ inputs: { host: "https://us.posthog.com", projectId: "42" } });
  assert.match(collectText(twView.panel), /連接 PostHog/);
});

test("runs HogQL queries with timezone, renders metrics/charts/breakdowns and Iconify icons", async () => {
  setupHost({ secret: "phx_test_key", timeZone: "America/New_York" });
  const { queries } = mockPostHogFetch({ live: 12 });

  const env = { inputs: { host: "https://us.posthog.com/", projectId: "42" } };
  await scheduled(env);
  const view = render(env);

  assert.equal(queries.length, 5);
  assert.equal(queries[0].url, "https://us.posthog.com/api/projects/42/query/");
  assert.equal(queries[0].auth, "Bearer phx_test_key");

  const seriesQuery = queries.find((q) => q.name === "metrixbar series");
  assert.ok(seriesQuery);
  assert.match(seriesQuery.sql, /toStartOfHour\(toTimeZone\(timestamp, 'America\/New_York'\)\)/);

  assert.equal(view.tray.title, "12");
  assert.equal(view.tray.tooltip, "12 users online");
  assert.equal(view.tray.iconTemplate, true);

  const panelText = collectText(view.panel);
  assert.match(panelText, /Project 42/);
  assert.match(panelText, /12 online/);
  assert.match(panelText, /1,200/);
  const colors = new Set<string>();
  for (const dark of [true, false]) {
    media.matches = dark;
    media.dispatchEvent(new Event("change"));
    await Promise.resolve();
    const themed = render(env);
    const chart = findNode(themed.panel, (n) => n.type === "Chart");
    assert.equal(themed.panel.props.theme, dark ? "vantablack" : "white");
    assert.ok(chart);
    const accent = (chart.props.series as { color: string }[]).at(-1)!.color;
    colors.add(accent);
    assert.match(accent ?? "", /^#[0-9a-f]{6}$/i);
    const mark = findNode(themed.panel, (n) => n.type === "Icon" && !!n.props.svg);
    assert.equal(mark?.props.textColor, accent);
    for (const widget of Object.values(themed.widget)) {
      const trend = findNode(widget, (n) => n.type === "Chart");
      assert.ok(trend);
      assert.equal(trend.props.type, "bar");
      assert.equal(trend.props.strokeWidth, undefined);
      const series = (trend.props.series as { points: number[]; color: string }[])[0];
      assert.equal(series.points.length, 24);
      if (series.points.some((value) => value > 0)) assert.equal(series.color, accent);
    }
  }
  assert.equal(colors.size, 2);
  const tabs = findNode(view.panel, (n) => n.type === "TabsBase");
  assert.ok(tabs && typeof tabs.props.onChange === "function");
  const changeTab = tabs.props.onChange as (index: number) => void;
  const readTab = async (index: number, icon?: string) => {
    changeTab(index);
    await Promise.resolve();
    const panel = render(env).panel;
    if (icon) assert.ok(findNode(panel, (n) => n.type === "Icon" && n.props.name === icon));
    return collectText(panel);
  };
  const row = findNode(
    view.panel,
    (n) => n.type === "ButtonBase" && n.props.tooltip === "signup_clicked · 310",
  );
  assert.ok(row && typeof row.props.onClick === "function");
  (row.props.onClick as () => void)();
  await Promise.resolve();
  assert.match(collectText(render(env).panel), /310/);
  assert.match(panelText, /signup_clicked/);
  assert.match(panelText, /14\.4k/);
  assert.doesNotMatch(panelText, /\/pricing/);
  assert.match(await readTab(1, "ri:file-text-line"), /\/pricing/);
  const sources = await readTab(2, "ri:links-line");
  assert.match(sources, /Direct/);
  assert.match(sources, /github\.com/);
  const metrics = await readTab(3);
  assert.match(metrics, /5,400/);
  assert.match(metrics, /3\.0/);
  assert.match(metrics, /12\.0/);
  assert.equal(queries.length, 5);
  changeTab(0);

  const chart = findNode(view.panel, (n) => n.type === "Chart");
  assert.ok(chart);
  assert.equal(chart.props.xKind, "time");
  assert.deepEqual(chart.props.axes, { x: true, y: false });
  assert.equal(chart.props.label, "Users and pageviews by hour");

  for (const iconName of [
    "ri:refresh-line",
    "ri:arrow-right-up-line",
    "ri:settings-3-line",
    "ri:arrow-up-line",
    "ri:flashlight-line",
  ]) {
    assert.ok(
      findNode(view.panel, (n) => n.type === "Icon" && n.props.name === iconName),
      `expected Iconify icon ${iconName} in panel`,
    );
  }

  // Switch range to 7D and verify daily timezone query.
  const segmented = findNode(view.panel, (n) => n.type === "SegmentedBase");
  assert.ok(segmented && typeof segmented.props.onChange === "function");
  (segmented.props.onChange as (value: number) => void)(1);
  await vi.waitFor(() => {
    const dailySeries = queries.find(
      (q) => q.name === "metrixbar series" && q.sql.includes("toStartOfDay"),
    );
    assert.ok(dailySeries);
    assert.match(dailySeries.sql, /toStartOfDay\(toTimeZone\(timestamp, 'America\/New_York'\)\)/);
    const weekChart = findNode(render(env).panel, (n) => n.type === "Chart");
    assert.equal(weekChart?.props.label, "Users and pageviews by day");
  });
});

test("renders macOS/Windows widgets and compact/minimal/expanded notch views", async () => {
  const host = setupHost({ secret: "phx_widget_key", platform: "darwin", notchMode: "compact" });
  mockPostHogFetch({ live: 18 });

  const env = { inputs: { host: "https://eu.posthog.com", projectId: "99" } };
  await scheduled(env);

  const compactView = render(env);
  assert.match(collectText(compactView.widget.small), /1,200/);
  assert.match(collectText(compactView.widget.small), /18 online/);
  assert.match(collectText(compactView.widget.medium), /Sessions/);
  assert.match(collectText(compactView.widget.large), /Top pages/);
  assert.match(collectText(compactView.widget.large), /\/pricing/);
  assert.ok(
    findNode(compactView.widget.small, (n) => n.type === "Icon" && typeof n.props.svg === "string"),
  );

  assert.equal(compactView.notch.compact.leading.type, "Icon");
  assert.equal(collectText(compactView.notch.compact.trailing), "18");
  assert.equal(compactView.notch.minimal.type, "Icon");
  assert.equal(compactView.notch.expanded, undefined);

  host.setNotchMode("expanded");
  const expandedView = render(env);
  assert.ok(expandedView.notch.expanded);
  const expandedText = collectText(expandedView.notch.expanded);
  assert.match(expandedText, /Project 99/);
  assert.match(expandedText, /18 online/);
  assert.match(expandedText, /1,200/);
  assert.ok(findNode(expandedView.notch.expanded, (n) => n.type === "Chart"));

  host.setPlatform("windows");
  const winView = render(env);
  assert.ok(
    findNode(
      winView.widget.small,
      (n) =>
        n.type === "Row" &&
        n.children.some((child) => typeof child !== "string" && child.type === "Chart"),
    ),
    "expected Windows small widget horizontal layout",
  );
  assert.match(collectText(winView.widget.medium), /1,200/);
  assert.match(collectText(winView.widget.medium), /18 online/);
  assert.ok(findNode(winView.widget.medium, (n) => n.type === "Chart"));
  assert.match(collectText(winView.widget.large), /Sessions/);
  assert.match(collectText(winView.widget.large), /Top pages/);
});

test("redacts personal API key from server error messages and maps HTTP errors", async () => {
  setupHost({ secret: "phx_super_secret_value" });
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ detail: "invalid key phx_super_secret_value" }), {
          status: 400,
        }),
    ),
  );

  const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
  await scheduled(env);
  const view = render(env);
  const serialized = JSON.stringify(view);
  assert.equal(serialized.includes("phx_super_secret_value"), false);
  assert.equal(serialized.includes("invalid key •••"), true);

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 403 })),
  );
  await scheduled(env);
  const forbiddenView = render(env);
  assert.match(
    collectText(forbiddenView.panel),
    /The API key needs query read access to this project\./,
  );
});

test("configures live user threshold in settings, sends silent latched notifications, and handles clicks", async () => {
  const host = setupHost({ secret: "phx_alert_key" });
  const mock = mockPostHogFetch({ live: 5 });

  const env = { inputs: { host: "https://us.posthog.com", projectId: "7" } };
  await scheduled(env);
  let view = render(env);

  // Navigate to Settings via Header icon button.
  const settingsBtn = findNode(view.panel, (n) => n.props.label === "Settings");
  assert.ok(settingsBtn && typeof settingsBtn.props.onClick === "function");
  (settingsBtn.props.onClick as () => void)();
  view = render(env);
  assert.match(collectText(view.panel), /Live user alerts/);
  assert.ok(
    findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:arrow-left-s-line"),
  );

  // Invalid threshold displays validation error.
  let input = findNode(view.panel, (n) => n.type === "TextInputBase");
  assert.ok(input && typeof input.props.onChange === "function");
  (input.props.onChange as (v: string) => void)("-3");
  let saveBtn = findNode(view.panel, (n) => n.key === "notify-save");
  assert.ok(saveBtn && typeof saveBtn.props.onClick === "function");
  (saveBtn.props.onClick as () => void)();
  await Promise.resolve();
  view = render(env);
  assert.match(collectText(view.panel), /Enter a non-negative whole number\./);

  // Save valid threshold (10) and enable live user alerts.
  input = findNode(view.panel, (n) => n.type === "TextInputBase");
  assert.ok(input && typeof input.props.onChange === "function");
  (input.props.onChange as (v: string) => void)("10");
  saveBtn = findNode(view.panel, (n) => n.key === "notify-save");
  assert.ok(saveBtn && typeof saveBtn.props.onClick === "function");
  (saveBtn.props.onClick as () => void)();
  await Promise.resolve();

  view = render(env);
  const toggle = findNode(view.panel, (n) => n.type === "SwitchBase");
  assert.ok(toggle && typeof toggle.props.onChange === "function");
  (toggle.props.onChange as (v: boolean) => void)(true);
  await Promise.resolve();

  const savedCfg = JSON.parse(host.storage.get("posthog.cfg") ?? "{}") as Record<string, unknown>;
  assert.equal(savedCfg.notifyEnabled, true);
  assert.equal(savedCfg.notifyThreshold, 10);

  // Live users rise above 10 -> sends one silent notification.
  mock.setLive(15);
  await scheduled(env);
  assert.equal(host.notifications.length, 1);
  assert.equal(host.notifications[0].title, "PostHog · 15 online");
  assert.equal(host.notifications[0].options?.body, "Above 10 in project 7.");
  assert.equal(host.notifications[0].options?.tag, "live-visitors");
  assert.equal(host.notifications[0].options?.silent, true);

  // Stays above 10 -> latched, no duplicate notification.
  mock.setLive(22);
  await scheduled(env);
  assert.equal(host.notifications.length, 1);

  // Drops back to threshold (10), then rises again -> notifies again.
  mock.setLive(10);
  await scheduled(env);
  mock.setLive(14);
  await scheduled(env);
  assert.equal(host.notifications.length, 2);

  // Notification click returns from settings to site page and opens panel.
  await event("system", { type: "notification.click", tag: "live-visitors" });
  assert.equal(host.panelOpen.mock.calls.length, 1);
  view = render(env);
  assert.match(collectText(view.panel), /Project 7/);
  assert.doesNotMatch(collectText(view.panel), /Live user alerts/);
});

test("keeps the tray on 24 hourly points when starting in the 7D range", async () => {
  setupHost({ secret: "phx_test_key" });
  const api = mockPostHogFetch();
  const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
  vi.resetModules();
  const { event, render, scheduled } = await import("../src/index.ts");
  const state = await import("../src/state.ts");
  state.patchCfg({ range: 1 });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });
  await scheduled(env);
  const view = render(env);
  const chart = findNode(view.tray.content, (n) => n.type === "Chart");
  assert.ok(chart);
  const series = chart.props.series as { points: unknown[] }[];
  assert.equal(series[0].points.length, 24);
  assert.ok(api.queries.some((q) => q.sql.includes("toStartOfDay")));
  assert.ok(api.queries.some((q) => q.sql.includes("toStartOfHour")));
});

test("opens dashboard inputs from the connection prompt", async () => {
  setupHost();
  const open = vi.fn(async () => {});
  Object.assign($metrix, { caniuse: async () => true, settings: { open } });
  vi.resetModules();
  const { event, render } = await import("../src/index.ts");
  await event("lifecycle", { type: "start" });
  const panel = render({ inputs: {} }).panel;
  const button = findNode(panel, (n) => n.props.label === "Open Settings");
  assert.ok(button && typeof button.props.onClick === "function");
  button.props.onClick();
  assert.deepEqual(open.mock.calls, [[{ section: "inputs" }]]);
});

test("persists segment choices and links validation to the threshold field", async () => {
  const host = setupHost({ secret: "fixture-key" });
  Object.assign($metrix, { caniuse: async () => true });
  vi.resetModules();
  const { event, render } = await import("../src/index.ts");
  await event("lifecycle", { type: "start" });
  const env = { inputs: { host: "https://analytics.example", projectId: "7" } };
  const shortcuts = render(env).panel.props.shortcuts as Record<string, () => void>;
  shortcuts["CmdOrCtrl+,"]();
  const control = (key: string) => {
    const node = findNode(render(env).panel, (n) => n.key === key);
    assert.ok(node, key);
    return node.props;
  };
  const styles = ["count", "sparkline"];
  for (const [index, style] of styles.entries()) {
    (control("tray-style").onChange as (index: number) => void)(index);
    await Promise.resolve();
    assert.equal(control("tray-style").value, index);
    const saved = JSON.parse(host.storage.get("posthog.cfg") ?? "{}") as { trayStyle: string };
    assert.equal(saved.trayStyle, style);
  }
  (control("notify-enabled").onChange as (enabled: boolean) => void)(true);
  await Promise.resolve();
  assert.equal(control("notify-enabled").value, true);
  assert.equal(control("notify-save").disabled, true);
  (control("notify-threshold").onChange as (value: string) => void)("-1");
  await Promise.resolve();
  assert.equal(control("notify-save").disabled, false);
  (control("notify-save").onClick as () => void)();
  await Promise.resolve();
  const invalid = control("notify-threshold");
  assert.equal(invalid.invalid, true);
  assert.ok(findNode(render(env).panel, (n) => n.key === invalid.errorMessage && !!n.key));
  (invalid.onSubmit as (value: string) => void)("42");
  await Promise.resolve();
  assert.equal(control("notify-threshold").invalid, false);
  assert.equal(control("notify-save").disabled, true);
  shortcuts.Escape();
  await Promise.resolve();
  assert.ok(findNode(render(env).panel, (n) => n.key === "range"));
});

test("keeps extreme counts and changes readable in compact views", () => {
  assert.equal(count(0), "0");
  assert.equal(count(1_200_000_000_000), "1.2T");
  assert.equal(percent(100_000), "10M%");
  assert.equal(percent(0.00001), "<0.1%");
  assert.equal(count(Infinity), "—");
  assert.equal(percent(NaN), "—");
});

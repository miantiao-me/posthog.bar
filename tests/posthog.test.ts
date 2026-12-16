import assert from "node:assert/strict";
import { beforeEach, test, vi } from "vite-plus/test";
import type { TreeNode } from "../src/bridge.ts";
import { bucketize, count, percent, safeTimeZone, SPANS, spanWindow } from "../src/format.ts";
import { event, render, scheduled } from "../src/index.ts";
import { notifyDraft, notifyError, patchCfg, sparkline24h } from "../src/state.ts";

const { media, reducedMedia } = vi.hoisted(() => {
  const darkQuery = Object.assign(new EventTarget(), { matches: false });
  const motionQuery = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (q: string) =>
    q.includes("reduced-motion") ? motionQuery : darkQuery,
  );
  return { media: darkQuery, reducedMedia: motionQuery };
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

  const invalidate = vi.fn<() => void>();
  const openURL = vi.fn<(url: string) => void>();
  const togglePanel = vi.fn<() => void>();
  const panelOpen = vi.fn<() => Promise<void>>(async () => {});
  const system = vi.fn<(command: "app.locale") => Promise<string>>(
    async () => options.locale ?? "en-US",
  );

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
  await event("lifecycle", { type: "stop" });
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  reducedMedia.matches = false;
  reducedMedia.dispatchEvent(new Event("change"));
  setupHost();
  patchCfg({
    range: 0,
    notifyEnabled: false,
    notifyThreshold: 100,
    trayStyle: "sparkline",
    notchSpikeAlert: true,
    notchSpikeExpand: false,
  });
  notifyDraft.value = "100";
  notifyError.value = "";
  await event("lifecycle", { type: "start" });
  render({ openMode: undefined, inputs: {} });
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

  assert.ok(compactView.notch);
  assert.equal(compactView.notch.compact.leading.type, "Icon");
  assert.equal(collectText(compactView.notch.compact.trailing), "18");
  assert.equal(compactView.notch.minimal.type, "Icon");
  assert.equal(compactView.notch.expanded, undefined);

  host.setNotchMode("expanded");
  const expandedView = render(env);
  assert.ok(expandedView.notch?.expanded);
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
  await event("lifecycle", { type: "stop" });
  setupHost({ secret: "phx_test_key" });
  const api = mockPostHogFetch();
  const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
  patchCfg({ range: 1 });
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
  await event("lifecycle", { type: "stop" });
  setupHost();
  const open = vi.fn<() => Promise<void>>(async () => {});
  Object.assign($metrix, { caniuse: async () => true, settings: { open } });
  await event("lifecycle", { type: "start" });
  const panel = render({ inputs: {} }).panel;
  const button = findNode(panel, (n) => n.props.label === "Open Settings");
  assert.ok(button && typeof button.props.onClick === "function");
  button.props.onClick();
  assert.deepEqual(open.mock.calls, [[{ section: "inputs" }]]);
});

test("persists segment choices and links validation to the threshold field", async () => {
  await event("lifecycle", { type: "stop" });
  const host = setupHost({ secret: "fixture-key" });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });
  const env = { inputs: { host: "https://analytics.example", projectId: "7" } };
  const initialPanel = render(env).panel;
  const shortcuts = initialPanel.props.shortcuts as Record<string, () => void>;
  assert.equal(shortcuts["CmdOrCtrl+,"], undefined);
  const settingsButton = findNode(initialPanel, (n) => n.key === "settings");
  assert.ok(settingsButton && typeof settingsButton.props.onClick === "function");
  (settingsButton.props.onClick as () => void)();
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

const BANNED_PANEL_TYPES = new Set([
  "Button",
  "Switch",
  "Segmented",
  "Tabs",
  "TextInput",
  "Select",
  "Slider",
  "Divider",
  "AlertDialog",
]);

function walkTree(
  node: TreeNode | string | null | undefined,
  visit: (node: TreeNode) => void,
): void {
  if (!node || typeof node === "string") return;
  visit(node);
  for (const child of node.children) walkTree(child, visit);
}

function assertPanelContracts(panel: TreeNode): void {
  const shortcuts = (panel.props.shortcuts ?? {}) as Record<string, unknown>;
  assert.equal("CmdOrCtrl+," in shortcuts, false, "must not bind host shortcut CmdOrCtrl+,");

  walkTree(panel, (node) => {
    assert.equal(
      BANNED_PANEL_TYPES.has(node.type),
      false,
      `banned native control in panel: ${node.type}`,
    );
    if (node.type === "Chart") {
      assert.ok(
        typeof node.props.label === "string" && node.props.label.length > 0,
        "Chart must provide accessible label",
      );
      assert.ok(
        typeof node.props.focusRingColor === "string" && node.props.focusRingColor.length > 0,
        "Panel Chart must provide focusRingColor",
      );
    }
    if (node.props.disabled === true) {
      assert.equal(node.props.hover, undefined, `disabled ${node.type} must not declare hover`);
      assert.equal(node.props.pressed, undefined, `disabled ${node.type} must not declare pressed`);
      assert.equal(
        node.props.dimDisabled,
        false,
        `disabled ${node.type} must opt out of dimDisabled`,
      );
    }
    if (node.type === "ButtonBase" && typeof node.props.tooltip === "string") {
      const visible = collectText(node).trim();
      if (visible) {
        assert.notEqual(
          node.props.tooltip,
          visible,
          `ButtonBase duplicates visible text in tooltip: ${visible}`,
        );
      }
    }
    if (node.type === "Row") {
      const rowText = node.children
        .filter((child): child is TreeNode => typeof child !== "string" && child.type === "Text")
        .map((child) => collectText(child).trim())
        .filter(Boolean);
      const sw = findNode(node, (n) => n.type === "SwitchBase");
      if (sw && typeof sw.props.tooltip === "string") {
        assert.equal(
          rowText.includes(sw.props.tooltip),
          false,
          `SwitchBase duplicates adjacent text in tooltip: ${sw.props.tooltip}`,
        );
      }
    }
    if (node.type === "ButtonBase") {
      for (const child of node.children) {
        if (
          typeof child !== "string" &&
          child.type === "Text" &&
          typeof child.props.tooltip === "string"
        ) {
          assert.notEqual(
            child.props.tooltip,
            collectText(child).trim(),
            `Text inside ButtonBase duplicates label in tooltip: ${child.props.tooltip}`,
          );
        }
      }
    }
  });
}

function assertWidgetNoCallbacks(widget: TreeNode): void {
  walkTree(widget, (node) => {
    for (const [k, v] of Object.entries(node.props)) {
      assert.notEqual(typeof v, "function", `widget ${node.type} must not carry callback ${k}`);
    }
    if (node.type === "Chart") {
      assert.ok(
        typeof node.props.label === "string" && node.props.label.length > 0,
        "widget Chart must provide accessible label",
      );
    }
  });
}

test("satisfies UI contracts across wide window, settings, partial error, tray, notch and widgets", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost({ secret: "phx_contract_key", notchMode: "expanded" });
  Object.assign($metrix, { caniuse: async () => true });
  mockPostHogFetch({ live: 150 });
  const env = {
    openMode: "window" as const,
    inputs: { host: "https://us.posthog.com", projectId: "42" },
  };
  await event("lifecycle", { type: "start" });
  await scheduled(env);

  const wideView = render(env);
  assertPanelContracts(wideView.panel);
  for (const w of Object.values(wideView.widget)) assertWidgetNoCallbacks(w);

  assert.ok(wideView.tray.content);
  const trayText = findNode(wideView.tray.content, (n) => n.type === "Text");
  assert.equal(trayText?.props.fontFeatures, "tnum");
  const trayChart = findNode(wideView.tray.content, (n) => n.type === "Chart");
  assert.ok(typeof trayChart?.props.label === "string" && trayChart.props.label.length > 0);

  // Settings page contracts (including notch switches)
  const settingsBtn = findNode(wideView.panel, (n) => n.key === "settings");
  assert.ok(settingsBtn && typeof settingsBtn.props.onClick === "function");
  (settingsBtn.props.onClick as () => void)();
  const settingsView = render(env);
  assertPanelContracts(settingsView.panel);
  const expandSwitch = findNode(settingsView.panel, (n) => n.key === "notch-spike-expand");
  assert.ok(expandSwitch);
  assert.equal(expandSwitch.props.tooltip, undefined);

  // Connect page contracts
  const connectView = render({ inputs: {} });
  assertPanelContracts(connectView.panel);
});

test("round-trips light -> dark -> light cleanly and isolates dark-only notch palette", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost({ secret: "phx_theme_key", notchMode: "expanded" });
  Object.assign($metrix, { caniuse: async () => true });
  patchCfg({ notifyThreshold: 10, notchSpikeAlert: true });
  mockPostHogFetch({ live: 25 });
  const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
  await event("lifecycle", { type: "start" });
  await scheduled(env);

  media.matches = false;
  media.dispatchEvent(new Event("change"));
  await Promise.resolve();
  const light1 = render(env);
  const light1Json = JSON.stringify(light1.panel);

  // Even in light mode, notch must stay on fixed high-contrast dark palette.
  const notchJson = JSON.stringify(light1.notch);
  assert.equal(notchJson.includes("#62626d"), false, "notch must not use light muted color");
  assert.equal(notchJson.includes("#107255"), false, "notch must not use light up color");
  assert.equal(notchJson.includes("#d63600"), false, "notch must not use light accent color");
  assert.equal(notchJson.includes("#62d7ad"), true, "notch must use fixed dark up color");
  assert.equal(notchJson.includes("#a1a1aa"), true, "notch must use fixed dark muted color");
  assert.equal(notchJson.includes("#ff9500"), true, "notch must use fixed dark accent color");

  media.matches = true;
  media.dispatchEvent(new Event("change"));
  await Promise.resolve();
  const darkView = render(env);
  assert.equal(darkView.panel.props.theme, "vantablack");
  assert.notEqual(JSON.stringify(darkView.panel), light1Json);

  media.matches = false;
  media.dispatchEvent(new Event("change"));
  await Promise.resolve();
  const light2 = render(env);
  assert.equal(light2.panel.props.theme, "white");
  assert.equal(JSON.stringify(light2.panel), light1Json);
});

test("hides notch surface, settings and spike setState on Linux", async () => {
  await event("lifecycle", { type: "stop" });
  const setState = vi.fn<() => Promise<string>>(async () => "ok");
  setupHost({ secret: "phx_linux_key", platform: "linux", notchMode: "expanded" });
  Object.assign($metrix, {
    caniuse: async () => true,
    notch: { setState },
  });
  patchCfg({ notifyThreshold: 5, notchSpikeAlert: true, notchSpikeExpand: true });
  mockPostHogFetch({ live: 50 });

  const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
  await event("lifecycle", { type: "start" });
  await scheduled(env);

  const view = render(env);
  assert.equal("notch" in view, false, "Linux render must omit notch");
  assert.equal(setState.mock.calls.length, 0, "Linux must not call notch.setState");

  const settingsBtn = findNode(view.panel, (n) => n.key === "settings");
  assert.ok(settingsBtn && typeof settingsBtn.props.onClick === "function");
  (settingsBtn.props.onClick as () => void)();
  const settingsPanel = render(env).panel;
  assert.equal(
    findNode(settingsPanel, (n) => n.key === "notch-spike-enabled"),
    null,
  );
  assert.equal(
    findNode(settingsPanel, (n) => n.key === "notch-spike-expand"),
    null,
  );
});

test("renders single top page in large widget and annotates snapshot time", async () => {
  setupHost({ secret: "phx_single_page", timeZone: "UTC" });
  const nowSec = Math.floor(Date.now() / 1000);
  const hourSec = nowSec - (nowSec % 3600);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        name?: string;
      };
      if (body.name === "metrixbar totals") {
        return new Response(JSON.stringify({ results: [[10, 12, 30, 50, 5, 6, 15, 25, 3]] }));
      }
      if (body.name === "metrixbar series") {
        return new Response(JSON.stringify({ results: [[hourSec, 10, 30]] }));
      }
      if (body.name === "metrixbar pages") {
        return new Response(JSON.stringify({ results: [["/only-page", 30]] }));
      }
      return new Response(JSON.stringify({ results: [] }));
    }),
  );

  const env = { inputs: { host: "https://us.posthog.com", projectId: "1" } };
  await scheduled(env);
  const view = render(env);
  const largeText = collectText(view.widget.large);
  assert.match(largeText, /Top pages/);
  assert.match(largeText, /\/only-page/);
  assert.match(largeText, /\d{2}:\d{2}/);
  assert.match(collectText(view.widget.small), /\d{2}:\d{2}/);
});

test("preserves 24h sparkline when 24H series fails, supports dismissing partial error, and backfills when switching back", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost({ secret: "phx_spark_key" });
  Object.assign($metrix, { caniuse: async () => true });
  const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
  await event("lifecycle", { type: "start" });

  mockPostHogFetch({ live: 12 });
  await scheduled(env);
  assert.equal(sparkline24h.value.length, 24);
  const savedSparkline = [...sparkline24h.value];

  // Now fail only the series query on next 24H refresh.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        name?: string;
      };
      if (body.name === "metrixbar series") {
        return new Response(JSON.stringify({ detail: "series temporarily unavailable" }), {
          status: 500,
        });
      }
      if (body.name === "metrixbar totals") {
        return new Response(
          JSON.stringify({ results: [[1200, 1800, 5400, 14400, 1000, 1500, 4500, 12000, 12]] }),
        );
      }
      return new Response(JSON.stringify({ results: [] }));
    }),
  );

  await scheduled(env);
  assert.deepEqual(sparkline24h.value, savedSparkline);

  let view = render(env);
  assert.match(collectText(view.panel), /series temporarily unavailable/);
  assert.ok(findNode(view.panel, (n) => n.key === "partial-retry"));
  const dismissBtn = findNode(view.panel, (n) => n.key === "dismiss-error");
  assert.ok(dismissBtn && typeof dismissBtn.props.onClick === "function");
  (dismissBtn.props.onClick as () => void)();
  view = render(env);
  assert.doesNotMatch(collectText(view.panel), /series temporarily unavailable/);

  // Switch to count-only, clear sparkline cache, then switch back to sparkline -> fetches 24h data.
  patchCfg({ trayStyle: "count", range: 1 });
  sparkline24h.value = [];
  const api = mockPostHogFetch({ live: 12 });
  patchCfg({ trayStyle: "sparkline" });
  await vi.waitFor(() => {
    assert.equal(sparkline24h.value.length, 24);
    assert.ok(
      api.queries.some((q) => q.name === "metrixbar series" && q.sql.includes("toStartOfHour")),
    );
  });
});

test("blocks invalid host URLs and unsafe timeZone values", async () => {
  const host = setupHost({
    secret: "phx_sec_key",
    timeZone: "America/New_York'; DROP TABLE events;--",
  });
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);

  for (const badHost of [
    "javascript:alert(1)",
    "file:///etc/passwd",
    "https://user:pass@us.posthog.com",
    "ftp://posthog.example.com",
  ]) {
    const env = { inputs: { host: badHost, projectId: "42" } };
    await scheduled(env);
    const view = render(env);
    assert.equal(fetchMock.mock.calls.length, 0, `must not fetch for ${badHost}`);
    assert.equal(host.openURL.mock.calls.length, 0);
    assert.match(
      collectText(view.panel),
      /Host must be an http:\/\/ or https:\/\/ URL without credentials\./,
    );
  }

  // Invalid timeZone falls back to UTC in HogQL.
  assert.equal(safeTimeZone("America/New_York'; DROP TABLE events;--"), "UTC");
  assert.equal(safeTimeZone("Asia/Kolkata"), "Asia/Kolkata");
  const { queries } = mockPostHogFetch({ live: 4 });
  await scheduled({ inputs: { host: "https://us.posthog.com", projectId: "42" } });
  const seriesQuery = queries.find((q) => q.name === "metrixbar series");
  assert.ok(seriesQuery);
  assert.match(seriesQuery.sql, /toTimeZone\(timestamp, 'UTC'\)/);
});

test("ignores stale responses across range switches and cleans up on lifecycle stop", async () => {
  setupHost({ secret: "phx_race_key" });
  const aborts: boolean[] = [];
  let resolveFirstTotals!: (res: Response) => void;
  let firstTotalsPending = true;
  const nowSec = Math.floor(Date.now() / 1000);
  const hourSec = nowSec - (nowSec % 3600);

  vi.stubGlobal(
    "fetch",
    vi.fn((_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        name?: string;
      };
      init?.signal?.addEventListener("abort", () => {
        aborts.push(true);
      });
      if (body.name === "metrixbar totals" && firstTotalsPending) {
        firstTotalsPending = false;
        return new Promise<Response>((resolve) => {
          resolveFirstTotals = resolve;
        });
      }
      if (body.name === "metrixbar totals") {
        return Promise.resolve(
          new Response(JSON.stringify({ results: [[777, 10, 20, 30, 5, 5, 5, 5, 9]] })),
        );
      }
      if (body.name === "metrixbar series") {
        return Promise.resolve(new Response(JSON.stringify({ results: [[hourSec, 10, 20]] })));
      }
      return Promise.resolve(new Response(JSON.stringify({ results: [] })));
    }),
  );

  const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
  const firstRun = scheduled(env);
  await Promise.resolve();

  // Switch range while first refresh is in flight; first request is aborted and ignored.
  const seg = findNode(render(env).panel, (n) => n.key === "range");
  assert.ok(seg && typeof seg.props.onChange === "function");
  (seg.props.onChange as (i: number) => void)(1);

  resolveFirstTotals(new Response(JSON.stringify({ results: [[99999, 1, 2, 3, 1, 1, 1, 1, 99]] })));
  await firstRun;
  await vi.waitFor(() => {
    assert.match(collectText(render(env).panel), /777/);
  });
  assert.doesNotMatch(collectText(render(env).panel), /99,999/);
  assert.ok(aborts.length > 0);

  // Stop lifecycle removes matchMedia listener and clears pending activity.
  await event("lifecycle", { type: "stop" });
  media.matches = true;
  media.dispatchEvent(new Event("change"));
  await Promise.resolve();
  assert.equal(render(env).panel.props.theme, "white");
});

test("respects prefers-reduced-motion, expires notch spike timer, and falls back when app.locale throws", async () => {
  vi.useFakeTimers();
  try {
    await event("lifecycle", { type: "stop" });
    const invalidate = vi.fn<() => void>();
    setupHost({ secret: "phx_motion_key", navigatorLanguages: ["zh-CN"] });
    Object.assign($metrix, {
      invalidate,
      caniuse: async (cap: string) => {
        if (cap === "app.locale") throw new Error("host error");
        return true;
      },
    });
    patchCfg({ notifyThreshold: 1, notchSpikeAlert: true });

    await event("lifecycle", { type: "start" });
    mockPostHogFetch({ live: 10 });
    const env = { inputs: { host: "https://us.posthog.com", projectId: "42" } };
    await scheduled(env);

    // Locale fell back to navigator.languages (zh-Hans) despite caniuse error.
    assert.match(collectText(render(env).panel), /项目 42/);

    // Notch spike activity exists and auto-clears after expiry timer.
    assert.ok(render(env).notch?.activity);
    const beforeCalls = invalidate.mock.calls.length;
    await vi.advanceTimersByTimeAsync(120_000);
    assert.equal(render(env).notch?.activity, undefined);
    assert.ok(invalidate.mock.calls.length > beforeCalls);

    // prefers-reduced-motion disables chart appear animation.
    reducedMedia.matches = true;
    reducedMedia.dispatchEvent(new Event("change"));
    const chart = findNode(render(env).panel, (n) => n.type === "Chart");
    assert.ok(chart);
    assert.equal((chart.props.theme as { appearDuration: number }).appearDuration, 0);
    assert.equal(chart.props.appear, false);
  } finally {
    vi.useRealTimers();
  }
});

test("bucketizes hourly and daily series accurately across DST fall-back and half-hour time zones", () => {
  // America/New_York fall-back DST on 2024-11-03:
  // 05:00Z = 01:00 EDT, 06:00Z = 01:00 EST — distinct timestamps must not collide!
  const dstNow = new Date("2024-11-03T07:20:00Z"); // 02:20 EST
  const [, , dstBuckets] = spanWindow(SPANS[0], dstNow, "America/New_York");
  assert.equal(dstBuckets.length, 24);
  const edt1 = Date.parse("2024-11-03T05:00:00Z");
  const est1 = Date.parse("2024-11-03T06:00:00Z");
  const dstValues = bucketize(
    [
      { x: edt1, y: 11 },
      { x: est1, y: 29 },
    ],
    dstBuckets,
    true,
    "America/New_York",
  );
  assert.equal(dstValues[21], 11);
  assert.equal(dstValues[22], 29);

  // Asia/Kolkata (+05:30) half-hour offset:
  // 2026-04-10T08:55:00Z is 14:25 IST; hour bucket starts at 08:30:00Z (14:00 IST).
  const istNow = new Date("2026-04-10T08:55:00Z");
  const [, , istHours] = spanWindow(SPANS[0], istNow, "Asia/Kolkata");
  assert.equal(istHours[23].toISOString(), "2026-04-10T08:30:00.000Z");
  const istValues = bucketize(
    [{ x: Date.parse("2026-04-10T08:30:00Z"), y: 42 }],
    istHours,
    true,
    "Asia/Kolkata",
  );
  assert.equal(istValues[23], 42);

  // Daily buckets in Asia/Kolkata: 2026-04-10 00:00 IST = 2026-04-09T18:30:00Z.
  const [, , istDays] = spanWindow(SPANS[1], istNow, "Asia/Kolkata");
  assert.equal(istDays[6].toISOString(), "2026-04-09T18:30:00.000Z");
  const istDayValues = bucketize(
    [{ x: Date.parse("2026-04-09T18:30:00Z"), y: 88 }],
    istDays,
    false,
    "Asia/Kolkata",
  );
  assert.equal(istDayValues[6], 88);
});

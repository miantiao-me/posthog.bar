import { batch, computed, signal } from "@preact/signals";
import { bucketize, safeTimeZone, SPANS, spanWindow } from "./format.ts";
import { fill, tr } from "./i18n.ts";
import type { MetrixEnv, OpenMode } from "./metrix.d.ts";

export interface CounterStats {
  users: number;
  sessions: number;
  pageviews: number;
  events: number;
}

export interface RankRow {
  x: string;
  y: number;
}

export interface SiteState {
  cur: CounterStats;
  prev: CounterStats;
  views: number[];
  users: number[];
  live: number | null;
  events: RankRow[] | null;
  pages: RankRow[] | null;
  referrers: RankRow[] | null;
  loaded: boolean;
  statsAvailable: boolean;
  seriesAvailable: boolean;
  err: string;
}

export interface StoredConfig {
  range: number;
  notifyEnabled: boolean;
  notifyThreshold: number;
  trayStyle: "count" | "sparkline";
  notchSpikeAlert: boolean;
  notchSpikeExpand: boolean;
}

export interface TrafficSpike {
  id: string;
  live: number;
  topEvent: string | null;
  topPage: string | null;
  expiresAt: number;
}

export type Page = "site" | "settings";

interface Session {
  key: string | null;
  base: string;
  project: string;
  apiKey: string;
}

interface RangeSnapshot {
  site: SiteState;
  buckets: Date[];
  loadedAt: number;
}

interface TotalsResult {
  cur: CounterStats;
  prev: CounterStats;
  live: number;
}

interface SeriesRow {
  x: number;
  users: number;
  views: number;
}

const EMPTY_COUNTERS: CounterStats = { users: 0, sessions: 0, pageviews: 0, events: 0 };

function loadConfig(): StoredConfig {
  const base: StoredConfig = {
    range: 0,
    notifyEnabled: false,
    notifyThreshold: 100,
    trayStyle: "sparkline",
    notchSpikeAlert: true,
    notchSpikeExpand: false,
  };
  try {
    const parsed = JSON.parse(localStorage.getItem("posthog.cfg") || "{}") as Partial<StoredConfig>;
    Object.assign(base, parsed);
  } catch {
    // Use default config when localStorage is empty or unavailable.
  }
  base.range = Math.min(Math.max(base.range | 0, 0), SPANS.length - 1);
  base.notifyEnabled = base.notifyEnabled === true;
  if (!Number.isSafeInteger(base.notifyThreshold) || base.notifyThreshold < 0) {
    base.notifyThreshold = 100;
  }
  base.trayStyle = base.trayStyle === "count" ? "count" : "sparkline";
  base.notchSpikeAlert = base.notchSpikeAlert !== false;
  base.notchSpikeExpand = base.notchSpikeExpand === true;
  return base;
}

export const cfg = signal<StoredConfig>(loadConfig());

export const isLinux = (): boolean =>
  typeof $metrix !== "undefined" && $metrix.platform === "linux";

export function normalizeHost(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const text = raw.trim();
  if (!text) return "";
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    return "";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
  if (parsed.username || parsed.password) return "";
  if (parsed.search || parsed.hash) return "";
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
}

export function safeHttpURL(raw: string): string | null {
  if (!raw) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  return parsed.toString();
}

let alertLatched = false;
let spikeTimer: ReturnType<typeof setTimeout> | null = null;
export const activeSpike = signal<TrafficSpike | null>(null);
export const notifyDraft = signal(String(cfg.value.notifyThreshold));
export const notifyError = signal("");
export const dismissedErr = signal("");
export const hostInvalid = signal(false);

function clearSpike(): void {
  if (spikeTimer !== null) {
    clearTimeout(spikeTimer);
    spikeTimer = null;
  }
  if (activeSpike.value) {
    activeSpike.value = null;
    if (typeof $metrix !== "undefined") $metrix.invalidate();
  }
}

export function dismissError(): void {
  dismissedErr.value = site.value.err;
}

export function patchCfg(patch: Partial<StoredConfig>): void {
  const old = cfg.value;
  const next: StoredConfig = { ...old, ...patch };
  if (
    old.notifyEnabled !== next.notifyEnabled ||
    old.notchSpikeAlert !== next.notchSpikeAlert ||
    old.notifyThreshold !== next.notifyThreshold
  ) {
    alertLatched = false;
    clearSpike();
  }
  cfg.value = next;
  try {
    localStorage.setItem("posthog.cfg", JSON.stringify(next));
  } catch {
    // Ignore quota or disabled localStorage errors.
  }
  if (
    old.trayStyle !== "sparkline" &&
    next.trayStyle === "sparkline" &&
    configured() &&
    canTrayContent.value &&
    sparkline24h.value.length < 2
  ) {
    if (SPANS[next.range].hours && site.value.seriesAvailable && site.value.users.length >= 2) {
      sparkline24h.value = site.value.users;
    } else {
      launchRefreshSparkline();
    }
  }
}

export function saveThreshold(value: string | number = notifyDraft.value): void {
  notifyDraft.value = String(value);
  const n = Number(notifyDraft.value);
  if (!notifyDraft.value.trim() || !Number.isSafeInteger(n) || n < 0) {
    notifyError.value = "Enter a non-negative whole number.";
    return;
  }
  notifyError.value = "";
  if (n !== cfg.value.notifyThreshold) patchCfg({ notifyThreshold: n });
}

function optionalSecret(name: string): string {
  try {
    return $metrix.secret(name) || "";
  } catch {
    return "";
  }
}

export function emptySite(): SiteState {
  return {
    cur: { ...EMPTY_COUNTERS },
    prev: { ...EMPTY_COUNTERS },
    views: [],
    users: [],
    live: null,
    events: null,
    pages: null,
    referrers: null,
    loaded: false,
    statsAvailable: false,
    seriesAvailable: false,
    err: "",
  };
}

let session: Session = { key: null, base: "", project: "", apiKey: "" };
export const site = signal<SiteState>(emptySite());
export const page = signal<Page>("settings");
export const loading = signal(0);
export const loadedAt = signal(0);
export const buckets = signal<Date[]>([]);
export const openMode = signal<OpenMode | undefined>(undefined);
export const isWideWindow = computed(
  () => openMode.value === "window" || openMode.value === "fullscreen",
);
export const sparkline24h = signal<number[]>([]);

export const canTrayContent = signal(false);
export const canTrayContentIcon = signal(false);
export const canNotchActivity = signal(false);
export const canNotchSetState = signal(false);
export const canOpenSettings = signal(false);

let capsInit: Promise<void> | null = null;

export function initCapabilities(): Promise<void> {
  if (capsInit) return capsInit;
  if (typeof $metrix === "undefined" || typeof $metrix.caniuse !== "function") {
    capsInit = Promise.resolve();
    return capsInit;
  }
  const probe = (name: string): Promise<boolean> =>
    $metrix.caniuse?.(name).catch(() => false) ?? Promise.resolve(false);
  capsInit = Promise.all([
    probe("render.tray.content"),
    probe("render.tray.content.icon"),
    probe("render.notch.activity"),
    probe("notch.setState"),
    probe("settings.open"),
  ]).then(([trayContent, trayIcon, notchAct, notchState, settingsOpen]) => {
    batch(() => {
      canTrayContent.value = trayContent;
      canTrayContentIcon.value = trayIcon;
      canNotchActivity.value = notchAct;
      canNotchSetState.value = notchState;
      canOpenSettings.value = settingsOpen;
    });
    $metrix.invalidate();
  });
  return capsInit;
}

export function openHostSettings(): void {
  if (!canOpenSettings.value) return;
  void $metrix.settings?.open({ section: "inputs" }).catch(() => {});
}

let gen = 0;
let controller: AbortController | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let liveController: AbortController | null = null;
let liveTimer: ReturnType<typeof setTimeout> | null = null;
let sparklineController: AbortController | null = null;
let sparklineTimer: ReturnType<typeof setTimeout> | null = null;
const rangeCache = new Map<number, RangeSnapshot>();

function abortRefresh(): void {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  if (controller) {
    controller.abort();
    controller = null;
  }
}

function abortLive(): void {
  if (liveTimer !== null) {
    clearTimeout(liveTimer);
    liveTimer = null;
  }
  if (liveController) {
    liveController.abort();
    liveController = null;
  }
}

function abortSparkline(): void {
  if (sparklineTimer !== null) {
    clearTimeout(sparklineTimer);
    sparklineTimer = null;
  }
  if (sparklineController) {
    sparklineController.abort();
    sparklineController = null;
  }
}

export function stop(): void {
  gen++;
  capsInit = null;
  abortRefresh();
  abortLive();
  abortSparkline();
  if (spikeTimer !== null) {
    clearTimeout(spikeTimer);
    spikeTimer = null;
  }
  loading.value = 0;
}

export const configured = (): boolean => Boolean(session.base && session.project && session.apiKey);
export const sessionProject = (): string => session.project;
export const dashboardURL = (): string =>
  configured()
    ? (safeHttpURL(`${session.base}/project/${encodeURIComponent(session.project)}`) ?? "")
    : "";

export function openDashboard(): void {
  const safe = safeHttpURL(dashboardURL());
  if (safe) $metrix.openURL(safe);
}

export function showSettings(): void {
  page.value = "settings";
}

export function back(): void {
  page.value = "site";
}

// Restarts session state whenever the inputs or the secret change.
export function initEndpoints(env?: MetrixEnv): void {
  if (env && "openMode" in env && openMode.value !== env.openMode) {
    openMode.value = env.openMode;
  }
  const inputs = env?.inputs ?? {};
  const rawHost = inputs.host;
  const rawProject = inputs.projectId;
  const rawHostText = typeof rawHost === "string" ? rawHost.trim() : "";
  const base = normalizeHost(rawHostText);
  const invalidHost = rawHostText.length > 0 && !base;
  const project =
    typeof rawProject === "string" || typeof rawProject === "number"
      ? String(rawProject).trim()
      : "";
  const apiKey = optionalSecret("apiKey").trim();
  const key = `${rawHostText}\n${base}\n${project}\n${apiKey}`;
  if (key === session.key) return;
  session = { key, base, project, apiKey };
  gen++;
  abortRefresh();
  abortLive();
  abortSparkline();
  rangeCache.clear();
  sparkline24h.value = [];
  clearSpike();
  alertLatched = false;
  batch(() => {
    hostInvalid.value = invalidHost;
    dismissedErr.value = "";
    site.value = emptySite();
    loadedAt.value = 0;
    loading.value = 0;
    page.value = configured() ? "site" : "settings";
  });
}

// Server text may echo the request, so the secret never reaches the panel.
function redact(msg: unknown, secret: string): string {
  const text = String(msg);
  return (secret ? text.split(secret).join("•••") : text).slice(0, 200);
}

function httpError(status: number, body: string): string {
  if (status === 401) return tr("The personal API key was rejected.");
  if (status === 403) return tr("The API key needs query read access to this project.");
  if (status === 404) return tr("Project not found. Check the host and project ID.");
  if (status === 429) return tr("PostHog rate limit reached. Try again later.");
  try {
    const parsed = JSON.parse(body) as { detail?: unknown };
    if (parsed.detail) return redact(parsed.detail, session.apiKey);
  } catch {
    // Ignore non-JSON error bodies.
  }
  return fill(tr("PostHog request failed: HTTP {status}"), { status });
}

async function hogql(name: string, sql: string, signal: AbortSignal): Promise<unknown[][]> {
  const endpoint = safeHttpURL(
    `${normalizeHost(session.base)}/api/projects/${encodeURIComponent(session.project)}/query/`,
  );
  if (!endpoint)
    throw new Error(tr("Host must be an http:// or https:// URL without credentials."));
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: { kind: "HogQLQuery", query: sql },
      name: `metrixbar ${name}`,
    }),
    signal,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(httpError(res.status, text));
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(tr("Invalid PostHog response."));
  }
  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray((data as { results?: unknown }).results)
  ) {
    throw new Error(tr("Invalid PostHog response."));
  }
  return (data as { results: unknown[][] }).results;
}

const at = (ms: number): string => `fromUnixTimestamp(${Math.floor(ms / 1000)})`;
const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

function metric(value: unknown): number {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === "" ||
    !Number.isFinite(Number(value)) ||
    Number(value) < 0
  ) {
    throw new Error(tr("Invalid PostHog response."));
  }
  return Number(value);
}

const pick = (cond: string): string =>
  `uniqIf(person_id, ${cond}), uniqIf($session_id, ${cond}), countIf(event = '$pageview' AND ${cond}), countIf(${cond})`;

// Counts the selected span, the previous span, and live users (last 5 minutes) in one pass.
async function totals(from: number, now: number, signal: AbortSignal): Promise<TotalsResult> {
  const cur = `timestamp >= ${at(from)}`;
  const prev = `timestamp < ${at(from)}`;
  const rows = await hogql(
    "totals",
    `SELECT ${pick(cur)}, ${pick(prev)}, uniqIf(person_id, timestamp >= ${at(now - 300e3)}) ` +
      `FROM events WHERE timestamp >= ${at(from - (now - from))} AND timestamp <= ${at(now)}`,
    signal,
  );
  // An aggregate always answers one row; anything else is a changed format.
  if (!Array.isArray(rows[0]) || rows[0].length < 9) {
    throw new Error(tr("Invalid PostHog response."));
  }
  const r = rows[0].map(metric);
  const stats = (offset: number): CounterStats => ({
    users: r[offset] || 0,
    sessions: r[offset + 1] || 0,
    pageviews: r[offset + 2] || 0,
    events: r[offset + 3] || 0,
  });
  return { cur: stats(0), prev: stats(4), live: r[8] || 0 };
}

async function liveCount(signal: AbortSignal): Promise<number> {
  const rows = await hogql(
    "live",
    `SELECT uniq(person_id) FROM events WHERE timestamp >= ${at(Date.now() - 300e3)}`,
    signal,
  );
  return metric(Array.isArray(rows[0]) ? rows[0][0] : undefined);
}

// Uses the same IANA zone as local Date buckets, including DST transitions.
async function series(
  sp: (typeof SPANS)[number],
  from: number,
  now: number,
  signal: AbortSignal,
): Promise<SeriesRow[]> {
  const zone = safeTimeZone($metrix.timeZone);
  const start = sp.hours ? "toStartOfHour" : "toStartOfDay";
  const rows = await hogql(
    "series",
    `SELECT toUnixTimestamp(${start}(toTimeZone(timestamp, '${zone}'))) AS b, uniq(person_id), countIf(event = '$pageview') ` +
      `FROM events WHERE timestamp >= ${at(from)} AND timestamp <= ${at(now)} GROUP BY b ORDER BY b LIMIT 1000`,
    signal,
  );
  return rows.map((row) => ({
    x: metric(row[0]) * 1000,
    users: metric(row[1]),
    views: metric(row[2]),
  }));
}

async function top(
  name: string,
  expr: string,
  metricExpr: string,
  where: string,
  from: number,
  now: number,
  signal: AbortSignal,
): Promise<RankRow[]> {
  const rows = await hogql(
    name,
    `SELECT ${expr} AS k, ${metricExpr} AS n FROM events WHERE ${where}timestamp >= ${at(from)} AND timestamp <= ${at(now)} ` +
      `GROUP BY k ORDER BY n DESC LIMIT 6`,
    signal,
  );
  return rows.map((row) => ({
    x: typeof row[0] === "string" || typeof row[0] === "number" ? String(row[0]) : "",
    y: num(row[1]),
  }));
}

function patchSite(patch: Partial<SiteState>): void {
  site.value = { ...site.value, ...patch };
}

export const stale = (): boolean => loadedAt.value === 0 || Date.now() - loadedAt.value > 60e3;

function launch(task: Promise<void>): void {
  // UI handlers return immediately so the host can render the loading frame.
  void Promise.resolve(task).catch(() => {});
}

export function launchRefresh(): void {
  launch(refresh());
}

export function launchRefreshLive(): void {
  launch(refreshLive());
}

export function launchRefreshSparkline(): void {
  launch(refreshSparkline());
}

// Notifies once when live users rise above the threshold, and again only after falling back to it.
export function evaluateAlert(n: number): void {
  const wantNotif = cfg.value.notifyEnabled;
  const wantNotch = !isLinux() && cfg.value.notchSpikeAlert && canNotchActivity.value;
  if (!wantNotif && !wantNotch) return;
  if (n <= cfg.value.notifyThreshold) {
    alertLatched = false;
    clearSpike();
    return;
  }
  if (alertLatched) return;
  alertLatched = true;
  if (wantNotif && typeof Notification === "function") {
    const body = fill(tr("Above {threshold} in project {project}."), {
      threshold: cfg.value.notifyThreshold,
      project: session.project,
    });
    try {
      void new Notification(`PostHog · ${fill(tr("{n} online"), { n })}`, {
        body,
        tag: "live-visitors",
        silent: true,
      });
    } catch {
      // Ignore notification errors on unsupported hosts.
    }
  }
  if (wantNotch) {
    const expiresAt = Date.now() + 120_000;
    if (spikeTimer !== null) clearTimeout(spikeTimer);
    activeSpike.value = {
      id: `spike-${Date.now()}`,
      live: n,
      topEvent: site.value.events?.[0]?.x || null,
      topPage: site.value.pages?.[0]?.x || null,
      expiresAt,
    };
    spikeTimer = setTimeout(() => {
      spikeTimer = null;
      if (activeSpike.value && activeSpike.value.expiresAt <= Date.now()) {
        activeSpike.value = null;
        if (typeof $metrix !== "undefined") $metrix.invalidate();
      }
    }, 120_000);
    $metrix.invalidate();
    if (!isLinux() && cfg.value.notchSpikeExpand && canNotchSetState.value) {
      void $metrix.notch?.setState("expanded", { durationMs: 8000 }).catch(() => {});
    }
  }
}

async function hourlyVisitors(now: number, signal: AbortSignal): Promise<number[]> {
  const [from, , bks] = spanWindow(SPANS[0], new Date(now));
  const rows = await series(SPANS[0], from, now, signal);
  return bucketize(
    rows.map((row) => ({ x: row.x, y: row.users })),
    bks,
    true,
  );
}

export async function refreshSparkline(): Promise<void> {
  if (!configured() || !canTrayContent.value || cfg.value.trayStyle !== "sparkline") return;
  abortSparkline();
  const currentGen = gen;
  const ctl = new AbortController();
  sparklineController = ctl;
  sparklineTimer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const values = await hourlyVisitors(Date.now(), ctl.signal);
    if (currentGen !== gen) return;
    sparkline24h.value = values;
    $metrix.invalidate();
  } catch {
    // Keep any previously loaded sparkline data on background failure.
  } finally {
    if (sparklineController === ctl) {
      abortSparkline();
    }
  }
}

export async function refresh(): Promise<void> {
  if (!configured()) return;
  abortRefresh();
  abortSparkline();
  const ctl = new AbortController();
  controller = ctl;
  refreshTimer = setTimeout(() => ctl.abort(new Error(tr("The request timed out."))), 20_000);
  const currentGen = ++gen;
  const sp = SPANS[cfg.value.range];
  const now = Date.now();
  const [from, , bks] = spanWindow(sp, new Date(now));
  dismissedErr.value = "";
  loading.value = 1;
  $metrix.invalidate();
  const sig = ctl.signal;
  const pv = "event = '$pageview' AND ";
  const needHourly = !sp.hours && canTrayContent.value && cfg.value.trayStyle === "sparkline";
  const res = await Promise.allSettled([
    totals(from, now, sig),
    series(sp, from, now, sig),
    top("events", "event", "count()", "", from, now, sig),
    top("pages", "properties.$pathname", "count()", pv, from, now, sig),
    top("referrers", "properties.$referring_domain", "uniq(person_id)", pv, from, now, sig),
    needHourly ? hourlyVisitors(now, sig) : Promise.resolve<number[] | null>(null),
  ]);
  if (controller === ctl) {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    controller = null;
  }
  if (currentGen !== gen) return;

  const core = res.slice(0, 5);
  const failed = core.find((item): item is PromiseRejectedResult => item.status === "rejected");
  const prevSite = site.value;
  const reason = failed?.reason as { message?: unknown } | undefined;
  const next: Partial<SiteState> = {
    loaded: true,
    err: failed ? String(reason?.message ?? failed.reason) : "",
  };

  if (res[0].status === "fulfilled") {
    next.cur = res[0].value.cur;
    next.prev = res[0].value.prev;
    next.live = res[0].value.live;
    next.statsAvailable = true;
  }

  const nextBuckets = res[1].status === "fulfilled" ? bks : null;
  if (res[1].status === "fulfilled") {
    const rows = res[1].value;
    const pts = (key: "users" | "views") => rows.map((row) => ({ x: row.x, y: row[key] }));
    next.users = bucketize(pts("users"), bks, sp.hours);
    next.views = bucketize(pts("views"), bks, sp.hours);
    next.seriesAvailable = true;
  }
  if (sp.hours) {
    if (res[1].status === "fulfilled" && next.users) sparkline24h.value = next.users;
  } else if (res[5].status === "fulfilled" && res[5].value !== null) {
    sparkline24h.value = res[5].value;
  }

  next.events = res[2].status === "fulfilled" ? res[2].value : (prevSite.events ?? []);
  next.pages = res[3].status === "fulfilled" ? res[3].value : (prevSite.pages ?? []);
  next.referrers = res[4].status === "fulfilled" ? res[4].value : (prevSite.referrers ?? []);

  batch(() => {
    loading.value = 0;
    if (nextBuckets) buckets.value = nextBuckets;
    site.value = { ...prevSite, ...next };
    if (!failed) loadedAt.value = Date.now();
  });
  if (res[0].status === "fulfilled") evaluateAlert(res[0].value.live);
  $metrix.invalidate();
}

export async function refreshLive(): Promise<void> {
  if (!configured() || loading.value > 0) return;
  abortLive();
  const currentGen = gen;
  const ctl = new AbortController();
  liveController = ctl;
  liveTimer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const n = await liveCount(ctl.signal);
    if (currentGen !== gen) return;
    patchSite({ live: n });
    evaluateAlert(n);
    $metrix.invalidate();
  } catch {
    // Background live poll failures keep the last known live count.
  } finally {
    if (liveController === ctl) {
      abortLive();
    }
  }
}

export function setRange(index: number): void {
  if (index < 0 || index >= SPANS.length || index === cfg.value.range) return;
  rangeCache.set(cfg.value.range, {
    site: site.value,
    buckets: buckets.value,
    loadedAt: loadedAt.value,
  });
  patchCfg({ range: index });
  const hit = rangeCache.get(index);
  gen++;
  abortRefresh();
  batch(() => {
    dismissedErr.value = "";
    loading.value = 0;
    site.value = hit ? hit.site : { ...emptySite(), live: site.value.live };
    buckets.value = hit ? hit.buckets : [];
    loadedAt.value = hit ? hit.loadedAt : 0;
  });
  if (stale()) launchRefresh();
  $metrix.invalidate();
}

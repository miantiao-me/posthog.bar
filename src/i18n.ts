import { signal } from "@preact/signals";

export type Locale = "en" | "zh-Hans" | "zh-Hant" | "ja" | "ko";

const STRINGS: Record<Exclude<Locale, "en">, Record<string, string>> = {
  "zh-Hans": {
    "Nothing in this range": "此时间范围内没有数据",
    Metrics: "指标",
    Above: "高于",
    "Above {threshold} in project {project}.": "项目 {project} 超过 {threshold}。",
    "Add the host, project ID and a personal API key with query read access in this dashboard's inputs.":
      "请在此看板的输入项中填写主机、项目 ID 和具有查询读取权限的个人 API 密钥。",
    "Connect to PostHog": "连接 PostHog",
    "Couldn't load stats": "无法加载统计数据",
    Count: "次数",
    Direct: "直接访问",
    Dismiss: "关闭",
    "Enter a non-negative whole number.": "请输入非负整数。",
    Events: "事件",
    "Events per user": "人均事件",
    "Host must be an http:// or https:// URL without credentials.":
      "主机地址必须是 http:// 或 https:// 网址，且不能包含用户名或密码。",
    "Invalid PostHog response.": "PostHog 响应无效。",
    "Live user alerts": "实时用户提醒",
    "Loading PostHog…": "正在加载 PostHog…",
    "Loading statistics…": "正在加载统计数据…",
    Notifications: "通知",
    "Notify once when live users rise above the threshold": "实时用户超过阈值时通知一次",
    "Auto-expand Notch on spike": "活跃激增时自动展开刘海",
    "Count + 24h sparkline": "人数 + 24h 趋势",
    "Count only": "仅人数",
    "Menu Bar": "菜单栏",
    "Menu bar style": "菜单栏样式",
    "Notch spike alert": "刘海活跃激增提醒",
    "Open PostHog": "打开 PostHog",
    "Open Settings": "打开设置",
    "Show a Notch activity pill when live users exceed the threshold":
      "实时用户超过阈值时在刘海显示活动提示",
    "Traffic spike": "活跃激增",
    "Open PostHog to configure your account.": "打开 PostHog 看板以配置账户。",
    "Open in PostHog": "在 PostHog 中打开",
    Pages: "页面",
    Pageviews: "页面浏览量",
    "PostHog rate limit reached. Try again later.": "已达到 PostHog 速率限制，请稍后重试。",
    "PostHog request failed: HTTP {status}": "PostHog 请求失败：HTTP {status}",
    "Project not found. Check the host and project ID.": "找不到项目，请检查主机和项目 ID。",
    "Project {id}": "项目 {id}",
    Range: "时间范围",
    Referrers: "引荐来源",
    Refresh: "刷新",
    Save: "保存",
    Sessions: "会话",
    Settings: "设置",
    "The API key needs query read access to this project.": "API 密钥需要此项目的查询读取权限。",
    "The personal API key was rejected.": "个人 API 密钥被拒绝。",
    "The request timed out.": "请求超时。",
    "Top pages": "热门页面",
    "Try again": "重试",
    Unknown: "未知",
    "User threshold": "用户阈值",
    Users: "用户",
    "Users and pageviews by day": "按天统计的用户和页面浏览量",
    "Users and pageviews by hour": "按小时统计的用户和页面浏览量",
    "Users by day": "按天统计的用户",
    "Users by hour": "按小时统计的用户",
    "Users in the last 24 hours": "过去 24 小时的用户",
    Views: "浏览量",
    "Views per session": "每次会话浏览量",
    "down {p}": "下降 {p}",
    new: "新增",
    "up {p}": "上升 {p}",
    "{n} online": "{n} 人在线",
    "{n} user in the last 5 minutes": "过去 5 分钟内 {n} 位用户",
    "{n} user online": "{n} 位用户在线",
    "{n} users in the last 5 minutes": "过去 5 分钟内 {n} 位用户",
    "{n} users online": "{n} 位用户在线",
  },
  "zh-Hant": {
    "Nothing in this range": "此時間範圍內沒有資料",
    Metrics: "指標",
    Above: "高於",
    "Above {threshold} in project {project}.": "專案 {project} 超過 {threshold}。",
    "Add the host, project ID and a personal API key with query read access in this dashboard's inputs.":
      "請在此看板的輸入項中填寫主機、專案 ID 和具有查詢讀取權限的個人 API 金鑰。",
    "Connect to PostHog": "連接 PostHog",
    "Couldn't load stats": "無法載入統計資料",
    Count: "次數",
    Direct: "直接造訪",
    Dismiss: "關閉",
    "Enter a non-negative whole number.": "請輸入非負整數。",
    Events: "事件",
    "Events per user": "每位使用者事件數",
    "Host must be an http:// or https:// URL without credentials.":
      "主機位址必須是 http:// 或 https:// 網址，且不能包含使用者名稱或密碼。",
    "Invalid PostHog response.": "PostHog 回應無效。",
    "Live user alerts": "即時使用者提醒",
    "Loading PostHog…": "正在載入 PostHog…",
    "Loading statistics…": "正在載入統計資料…",
    Notifications: "通知",
    "Notify once when live users rise above the threshold": "即時使用者超過門檻時通知一次",
    "Auto-expand Notch on spike": "活躍激增時自動展開瀏海",
    "Count + 24h sparkline": "人數 + 24h 趨勢",
    "Count only": "僅人數",
    "Menu Bar": "選單列",
    "Menu bar style": "選單列樣式",
    "Notch spike alert": "瀏海活躍激增提醒",
    "Open PostHog": "開啟 PostHog",
    "Open Settings": "開啟設定",
    "Show a Notch activity pill when live users exceed the threshold":
      "即時使用者超過門檻時在瀏海顯示活動提示",
    "Traffic spike": "活躍激增",
    "Open PostHog to configure your account.": "開啟 PostHog 看板以設定帳號。",
    "Open in PostHog": "在 PostHog 中開啟",
    Pages: "頁面",
    Pageviews: "頁面瀏覽量",
    "PostHog rate limit reached. Try again later.": "已達到 PostHog 速率限制，請稍後再試。",
    "PostHog request failed: HTTP {status}": "PostHog 請求失敗：HTTP {status}",
    "Project not found. Check the host and project ID.": "找不到專案，請檢查主機和專案 ID。",
    "Project {id}": "專案 {id}",
    Range: "時間範圍",
    Referrers: "參照來源",
    Refresh: "重新整理",
    Save: "儲存",
    Sessions: "工作階段",
    Settings: "設定",
    "The API key needs query read access to this project.": "API 金鑰需要此專案的查詢讀取權限。",
    "The personal API key was rejected.": "個人 API 金鑰遭拒。",
    "The request timed out.": "請求逾時。",
    "Top pages": "熱門頁面",
    "Try again": "重試",
    Unknown: "未知",
    "User threshold": "使用者門檻",
    Users: "使用者",
    "Users and pageviews by day": "按天統計的使用者和頁面瀏覽量",
    "Users and pageviews by hour": "按小時統計的使用者和頁面瀏覽量",
    "Users by day": "按天統計的使用者",
    "Users by hour": "按小時統計的使用者",
    "Users in the last 24 hours": "過去 24 小時的使用者",
    Views: "瀏覽量",
    "Views per session": "每個工作階段瀏覽量",
    "down {p}": "下降 {p}",
    new: "新增",
    "up {p}": "上升 {p}",
    "{n} online": "{n} 人在線",
    "{n} user in the last 5 minutes": "過去 5 分鐘內 {n} 位使用者",
    "{n} user online": "{n} 位使用者在線",
    "{n} users in the last 5 minutes": "過去 5 分鐘內 {n} 位使用者",
    "{n} users online": "{n} 位使用者在線",
  },
  ja: {
    "Nothing in this range": "この期間にはデータがありません",
    Metrics: "指標",
    Above: "しきい値",
    "Above {threshold} in project {project}.":
      "プロジェクト {project} で {threshold} を超えました。",
    "Add the host, project ID and a personal API key with query read access in this dashboard's inputs.":
      "このダッシュボードの入力項目に、ホスト、プロジェクト ID、クエリ読み取り権限のある個人 API キーを追加してください。",
    "Connect to PostHog": "PostHog に接続",
    "Couldn't load stats": "統計を読み込めません",
    Count: "回数",
    Direct: "直接",
    Dismiss: "閉じる",
    "Enter a non-negative whole number.": "0 以上の整数を入力してください。",
    Events: "イベント",
    "Events per user": "ユーザーあたりのイベント",
    "Host must be an http:// or https:// URL without credentials.":
      "ホストは認証情報を含まない http:// または https:// の URL にしてください。",
    "Invalid PostHog response.": "PostHog の応答が無効です。",
    "Live user alerts": "リアルタイムユーザーの通知",
    "Loading PostHog…": "PostHog を読み込み中…",
    "Loading statistics…": "統計を読み込み中…",
    Notifications: "通知",
    "Notify once when live users rise above the threshold":
      "リアルタイムユーザーがしきい値を超えたら一度通知",
    "Auto-expand Notch on spike": "急増時にノッチを自動展開",
    "Count + 24h sparkline": "人数 + 24時間推移",
    "Count only": "人数のみ",
    "Menu Bar": "メニューバー",
    "Menu bar style": "メニューバースタイル",
    "Notch spike alert": "ノッチ急増アラート",
    "Open PostHog": "PostHog を開く",
    "Open Settings": "設定を開く",
    "Show a Notch activity pill when live users exceed the threshold":
      "リアルタイムユーザーがしきい値を超えたらノッチにアクティビティを表示",
    "Traffic spike": "トラフィック急増",
    "Open PostHog to configure your account.": "PostHog を開いてアカウントを設定してください。",
    "Open in PostHog": "PostHog で開く",
    Pages: "ページ",
    Pageviews: "ページビュー",
    "PostHog rate limit reached. Try again later.":
      "PostHog のレート制限に達しました。しばらくしてから再試行してください。",
    "PostHog request failed: HTTP {status}": "PostHog のリクエストに失敗しました：HTTP {status}",
    "Project not found. Check the host and project ID.":
      "プロジェクトが見つかりません。ホストとプロジェクト ID を確認してください。",
    "Project {id}": "プロジェクト {id}",
    Range: "期間",
    Referrers: "参照元",
    Refresh: "更新",
    Save: "保存",
    Sessions: "セッション",
    Settings: "設定",
    "The API key needs query read access to this project.":
      "API キーにはこのプロジェクトのクエリ読み取り権限が必要です。",
    "The personal API key was rejected.": "個人 API キーが拒否されました。",
    "The request timed out.": "リクエストがタイムアウトしました。",
    "Top pages": "上位のページ",
    "Try again": "再試行",
    Unknown: "不明",
    "User threshold": "ユーザーのしきい値",
    Users: "ユーザー",
    "Users and pageviews by day": "日ごとのユーザーとページビュー",
    "Users and pageviews by hour": "時間ごとのユーザーとページビュー",
    "Users by day": "日ごとのユーザー",
    "Users by hour": "時間ごとのユーザー",
    "Users in the last 24 hours": "過去 24 時間のユーザー",
    Views: "表示回数",
    "Views per session": "セッションあたりの表示回数",
    "down {p}": "{p} 減少",
    new: "新規",
    "up {p}": "{p} 増加",
    "{n} online": "{n} 人がオンライン",
    "{n} user in the last 5 minutes": "過去 5 分間に {n} 人のユーザー",
    "{n} user online": "{n} 人のユーザーがオンライン",
    "{n} users in the last 5 minutes": "過去 5 分間に {n} 人のユーザー",
    "{n} users online": "{n} 人のユーザーがオンライン",
  },
  ko: {
    "Nothing in this range": "이 기간에는 데이터가 없습니다",
    Metrics: "지표",
    Above: "기준",
    "Above {threshold} in project {project}.":
      "프로젝트 {project}에서 {threshold}을(를) 넘었습니다.",
    "Add the host, project ID and a personal API key with query read access in this dashboard's inputs.":
      "이 대시보드의 입력 항목에 호스트, 프로젝트 ID, 쿼리 읽기 권한이 있는 개인 API 키를 추가하세요.",
    "Connect to PostHog": "PostHog 연결",
    "Couldn't load stats": "통계를 불러올 수 없습니다",
    Count: "횟수",
    Direct: "직접",
    Dismiss: "닫기",
    "Enter a non-negative whole number.": "0 이상의 정수를 입력하세요.",
    Events: "이벤트",
    "Events per user": "사용자당 이벤트",
    "Host must be an http:// or https:// URL without credentials.":
      "호스트는 자격 증명이 없는 http:// 또는 https:// URL이어야 합니다.",
    "Invalid PostHog response.": "PostHog 응답이 올바르지 않습니다.",
    "Live user alerts": "실시간 사용자 알림",
    "Loading PostHog…": "PostHog를 불러오는 중…",
    "Loading statistics…": "통계를 불러오는 중…",
    Notifications: "알림",
    "Notify once when live users rise above the threshold":
      "실시간 사용자가 기준을 넘으면 한 번 알림",
    "Auto-expand Notch on spike": "급증 시 노치 자동 확장",
    "Count + 24h sparkline": "인원 + 24시간 추세",
    "Count only": "인원만",
    "Menu Bar": "메뉴 막대",
    "Menu bar style": "메뉴 막대 스타일",
    "Notch spike alert": "노치 트래픽 급증 알림",
    "Open PostHog": "PostHog 열기",
    "Open Settings": "설정 열기",
    "Show a Notch activity pill when live users exceed the threshold":
      "실시간 사용자가 기준을 넘으면 노치에 활동 표시",
    "Traffic spike": "트래픽 급증",
    "Open PostHog to configure your account.": "PostHog를 열어 계정을 설정하세요.",
    "Open in PostHog": "PostHog에서 열기",
    Pages: "페이지",
    Pageviews: "페이지뷰",
    "PostHog rate limit reached. Try again later.":
      "PostHog 요청 한도에 도달했습니다. 나중에 다시 시도하세요.",
    "PostHog request failed: HTTP {status}": "PostHog 요청 실패: HTTP {status}",
    "Project not found. Check the host and project ID.":
      "프로젝트를 찾을 수 없습니다. 호스트와 프로젝트 ID를 확인하세요.",
    "Project {id}": "프로젝트 {id}",
    Range: "기간",
    Referrers: "리퍼러",
    Refresh: "새로 고침",
    Save: "저장",
    Sessions: "세션",
    Settings: "설정",
    "The API key needs query read access to this project.":
      "API 키에 이 프로젝트의 쿼리 읽기 권한이 필요합니다.",
    "The personal API key was rejected.": "개인 API 키가 거부되었습니다.",
    "The request timed out.": "요청 시간이 초과되었습니다.",
    "Top pages": "인기 페이지",
    "Try again": "다시 시도",
    Unknown: "알 수 없음",
    "User threshold": "사용자 기준",
    Users: "사용자",
    "Users and pageviews by day": "일별 사용자 및 페이지뷰",
    "Users and pageviews by hour": "시간별 사용자 및 페이지뷰",
    "Users by day": "일별 사용자",
    "Users by hour": "시간별 사용자",
    "Users in the last 24 hours": "최근 24시간 사용자",
    Views: "조회수",
    "Views per session": "세션당 조회수",
    "down {p}": "{p} 감소",
    new: "신규",
    "up {p}": "{p} 증가",
    "{n} online": "{n}명 온라인",
    "{n} user in the last 5 minutes": "최근 5분 동안 사용자 {n}명",
    "{n} user online": "사용자 {n}명 온라인",
    "{n} users in the last 5 minutes": "최근 5분 동안 사용자 {n}명",
    "{n} users online": "사용자 {n}명 온라인",
  },
};

export function matchLocale(tag: string): Locale | null {
  const lower = tag.trim().toLowerCase().replaceAll("_", "-");
  if (/^zh-(hant|tw|hk|mo)(?:-|$)/.test(lower)) return "zh-Hant";
  if (/^zh(?:-|$)/.test(lower)) return "zh-Hans";
  if (/^ja(?:-|$)/.test(lower)) return "ja";
  if (/^ko(?:-|$)/.test(lower)) return "ko";
  if (/^en(?:-|$)/.test(lower)) return "en";
  return null;
}

function detectLanguage(): Locale {
  if (typeof navigator === "undefined") return "en";
  const tags = Array.isArray(navigator.languages)
    ? navigator.languages
    : typeof navigator.language === "string"
      ? [navigator.language]
      : [];
  for (const tag of tags) {
    const matched = matchLocale(String(tag));
    if (matched) return matched;
  }
  return "en";
}

export const currentLocale = signal<Locale>(detectLanguage());

export async function initLocale(): Promise<void> {
  let next: Locale | null = null;
  if (typeof $metrix !== "undefined") {
    try {
      if (await $metrix.caniuse?.("app.locale")) {
        const raw = await $metrix.system?.("app.locale");
        if (raw) next = matchLocale(raw) ?? "en";
      }
    } catch {
      // Fall back to navigator languages when host locale APIs fail.
    }
  }
  if (!next) next = detectLanguage();
  if (next !== currentLocale.value) {
    currentLocale.value = next;
    if (typeof $metrix !== "undefined") $metrix.invalidate();
  }
}

export function tr(source: string): string {
  const lang = currentLocale.value;
  if (lang === "en") return source;
  return STRINGS[lang][source] ?? source;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    values[key] === undefined ? "" : String(values[key]),
  );
}

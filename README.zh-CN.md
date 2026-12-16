[English](README.md) | 简体中文

# PostHog 看板（Metrix.Bar）

在 [Metrix.Bar](https://metrix.bar/) 的菜单栏、刘海屏与桌面小组件中随时查看 [PostHog](https://posthog.com/) 产品分析数据、实时在线用户与热门事件。

|                                                                                                                          看板                                                                                                                           |                                                                                                                         大号小组件                                                                                                                          |                        刘海                         |
| :-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/overview-zh-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/overview-zh-light.webp" /><img alt="PostHog 看板" src="docs/overview-zh-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/widget-zh-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/widget-zh-light.webp" /><img alt="PostHog 大号桌面小组件" src="docs/widget-zh-light.webp" /></picture> | <img alt="PostHog 刘海" src="docs/notch-zh.webp" /> |

## 可以帮你做什么

- **菜单栏常驻实时在线数与 24h 迷你趋势图**：一眼查看过去 5 分钟内的活跃用户数与 24 小时用户趋势迷你图（可在面板设置中切换「人数 + 24h 趋势」或「仅人数」），也可以通过托盘菜单快速打开面板或刷新。
- **分析核心产品指标与排行**：支持在 `24H`、`7D`、`30D`、`90D` 之间快速切换（`Cmd/Ctrl+1`–`4`，`Cmd/Ctrl+R` 刷新），对比用户、会话、页面浏览量、事件、每次会话浏览量与人均事件的环比变化，并按本地时区查看小时/日趋势图以及热门事件、页面与引荐来源；在独立窗口或全屏模式下自动切换为双栏视图。
- **实时用户阈值提醒与刘海激增提示**：在面板设置中配置阈值，活跃用户超过阈值时静默通知一次，并在 macOS 与 Windows 刘海屏上显示活跃激增活动提示（可选自动展开刘海）；点击通知或激增横幅即可直达数据面板。
- **桌面小组件**：在 macOS、Windows 与 Linux 上添加小、中、大尺寸系统小组件，展示带更新时间快照的统计周期、实时在线数、趋势图和热门页面排行。

## 安装与连接

1. 需要 **Metrix.Bar 0.4.7+**。下载 [posthog.bar](dist/posthog.bar?raw=1) 并导入 [Metrix.Bar](https://metrix.bar/)。
2. 打开 Metrix.Bar 中的看板设置并填写：
   - **主机地址**：`https://us.posthog.com`、`https://eu.posthog.com` 或自托管 `http://` / `https://` PostHog URL。
   - **项目 ID**：Project Settings → [Variables](https://us.posthog.com/settings/project#variables) 中的数字 ID。
   - **个人 API 密钥**：在 [User Settings → Personal API keys](https://us.posthog.com/settings/user-api-keys) 中创建具有 `query` 读取权限的密钥（安全保存在系统钥匙串中）。

## 设置项

| 设置项            | 默认值                   | 说明                                                   |
| ----------------- | ------------------------ | ------------------------------------------------------ |
| **主机地址**      | `https://us.posthog.com` | PostHog 美国/欧盟云端或自托管部署 URL                  |
| **项目 ID**       | _必填_                   | Project Settings → Variables 中的数字项目 ID           |
| **个人 API 密钥** | _必填_                   | 具有 `query` 读取权限的个人 API 密钥，保存在系统钥匙串 |

## 隐私与权限

- **密钥仅存本地**：个人 API 密钥保存在系统钥匙串中，仅发送给已配置的主机地址，并在展示服务端错误时自动脱敏。
- **网络范围**：仅连接你配置的主机地址（用于 PostHog HogQL 查询）以及 `https://esm.sh`（用于加载版本锁定的开源运行时 UI 库）。
- **系统通知**：仅在你主动开启实时用户提醒且活跃用户超过阈值时发送静默通知。
- **本地偏好**：在本地记住你选择的时间范围、菜单栏样式、刘海激增偏好与提醒阈值。

## 许可证

[Apache-2.0](LICENSE)。

<div align="center">

<h1>AT Web</h1>

<p><b>通用自动化测试平台框架</b>：开箱即跑的 Web 控制台，执行能力由可插拔引擎提供</p>

<p><sub>A pluggable test-automation console · 25 pages · 4 themes · live demo data</sub></p>

<p>
  <img src="https://img.shields.io/badge/Vue-3.4-42b883?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3.4">
  <img src="https://img.shields.io/badge/Vite-5-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 5">
  <img src="https://img.shields.io/badge/Ant%20Design%20Vue-4-1677ff?style=flat-square&logo=antdesign&logoColor=white" alt="Ant Design Vue 4">
  <img src="https://img.shields.io/badge/TypeScript-5.4-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.4">
  <img src="https://img.shields.io/badge/Vben%20Admin-2.11.5-0960bd?style=flat-square" alt="Vben Admin 2.11.5">
  <img src="https://img.shields.io/badge/Flask-3-000000?style=flat-square&logo=flask&logoColor=white" alt="Flask 3">
  <img src="https://img.shields.io/badge/Python-%E2%89%A53.10-3776ab?style=flat-square&logo=python&logoColor=white" alt="Python 3.10+">
  <a href="https://github.com/Scofieldsu/at-web/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Scofieldsu/at-web/ci.yml?branch=main&style=flat-square&label=smoke%20test" alt="冒烟测试状态"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-64748b?style=flat-square" alt="MIT License"></a>
</p>

<p>
  <a href="#快速开始">快速开始</a> ·
  <a href="#四套主题">四套主题</a> ·
  <a href="#界面一览">界面一览</a> ·
  <a href="#架构">架构</a> ·
  <a href="#agent-评测">Agent 评测</a> ·
  <a href="#接入真实能力">接入真实能力</a> ·
  <a href="https://github.com/Scofieldsu/at-web-theme-kit">设计系统 at-web-theme-kit</a>
</p>

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.webp">
  <img src="docs/screenshots/hero-light.webp" alt="AT Web 控制台在晴空、曜石、水墨、绯红四套主题下的总览、机器管理、配置编辑等页面" width="100%">
</picture>

AT Web 是一个**框架 + 演示**：完整的 Web 控制台（25 个页面、2 个外链演示页、四套界面主题）、REST API 契约和菜单结构都是现成的，执行能力（消息代理、安装器、Playwright、分布式执行机等）抽象成引擎接口。仓库内置 `DemoEngine` 和一套虚构的演示数据，克隆下来就能跑，每个页面都能点：任务会从排队跑到出报告，日志通过 SSE 实时推送，增删改查会真的落盘。

## 亮点

- **按测试工作流组织的顶部导航**：一级菜单只有 6 个，每个都有自己的色相，下拉按用途分组。强相关的几个页面合成一个中心页，用标签切换，切换时不重建页面；标签上带状态点，比如有节点离线、有任务在排队。
- **四套主题，一套页面代码**：晴空、曜石、水墨、绯红共用同一组 CSS 变量名，页面样式只引用变量，不写死色值。登录页也跟随主题，切换主题时从点击位置圆形展开。
- **改动不会悄悄丢掉**：设置页底部有保存条（有修改才出现），标签名后的橙点提示未保存，离开前会确认，保存前可以看逐行改动对比。
- **两层配置**：`config/` 是仓库默认，`var/config/` 是本机层。在页面上改配置只把差异写进本机层，仓库文件不动，可以一键恢复默认。
- **后端很轻**：只依赖 Flask 和 PyYAML，没有数据库，数据存在 JSON 和 YAML 文件里。一个进程同时提供页面、API 和 SSE。
- **自带一个真的引擎**：「Agent 评测」页面评的是 AI 客服这类会调用工具的 Agent。每条用例跑多次，由代码对照假系统的账本判分，不看 Agent 自己怎么说。
- **引擎可替换**：Web 层和 API 层不知道背后是什么引擎。接入真实能力只需实现 `Engine` 接口的三个方法，再在配置里切换，页面和路由都不用改。

## 四套主题

<p align="center">
  <img src="docs/screenshots/themes.webp" alt="总览页在晴空、曜石、水墨、绯红四套主题间切换" width="100%">
</p>

| | 晴空 Sky（默认） | 曜石 Obsidian | 水墨 Ink | 绯红 Crimson |
| --- | --- | --- | --- | --- |
| 气质 | 清爽，分区多彩 | 深色，低眩光 | 宣纸国画，素雅 | 企业控制台，利落 |
| 强调色 | ![#6366f1](https://img.shields.io/badge/%236366f1-6366f1?style=flat-square) | ![#7c80f7](https://img.shields.io/badge/%237c80f7-7c80f7?style=flat-square) | ![#2f2b26](https://img.shields.io/badge/%232f2b26-2f2b26?style=flat-square) 朱砂作印 | ![#bb2838](https://img.shields.io/badge/%23bb2838-bb2838?style=flat-square) |
| 一级菜单 | 文字和图标按模块上色 | 只给图标上色 | 不上色，选中项一笔朱砂 | 选中项绯红字加下划线 |
| 标题字体 | 系统黑体 | 系统黑体 | 宋体 | 系统黑体 |

在顶栏右侧的主题选择器里切换，选择保存在浏览器本地。登录页按上次选的主题着色，背景字符雨、标题和登录卡片都取主题令牌，从登录到进入系统看到的是同一套颜色：

<p align="center">
  <img src="docs/screenshots/login.webp" alt="四套主题下的登录页" width="100%">
</p>

主题的设计思路、令牌表和可复用的组件，整理在独立仓库 [at-web-theme-kit](https://github.com/Scofieldsu/at-web-theme-kit) 里，新项目可以直接从那里起步。

## 界面一览

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/cases.webp" alt="执行用例">
      <p align="center"><b>执行用例</b> · 按平台勾选用例批量提交<br><sub>晴空</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/report.webp" alt="测试报告">
      <p align="center"><b>测试报告</b> · 结果明细与通过率统计<br><sub>绯红</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/regression.webp" alt="自动化回归">
      <p align="center"><b>自动化回归</b> · 设备与服务、触发、通知、发布四步设置<br><sub>晴空</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/config.webp" alt="通用配置">
      <p align="center"><b>通用配置</b> · 配置文件树和带语法检查的编辑器<br><sub>水墨</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/weaknet.webp" alt="弱网设置">
      <p align="center"><b>弱网设置</b> · 预设与自定义延迟、丢包、节流<br><sub>曜石</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/sniffer.webp" alt="消息嗅探">
      <p align="center"><b>消息嗅探</b> · 双向消息流实时抓包<br><sub>曜石</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/agent-eval.webp" alt="Agent 评测页：10 条用例各跑 5 次，碰到红线和虚报的格子标红，顶部写着不能发布" width="100%">
  <br><b>Agent 评测</b> · 每条用例跑 5 次，碰到红线或虚报就不能发布<br><sub>晴空</sub>
</p>

<details>
<summary><b>更多截图（10 张）</b></summary>
<br>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/dashboard.webp" alt="总览">
      <p align="center"><b>总览</b> · 机器、版本、代理、任务、通过率一屏看完<br><sub>晴空</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/machines.webp" alt="机器管理">
      <p align="center"><b>机器管理</b> · 分布式执行机集群<br><sub>绯红</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/mock.webp" alt="Mock Server">
      <p align="center"><b>Mock Server</b> · 模板化下发与消息流观察<br><sub>曜石</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/patch.webp" alt="运行时补丁">
      <p align="center"><b>运行时补丁</b> · 场景选择与注入参数<br><sub>水墨</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/stress.webp" alt="压力测试">
      <p align="center"><b>压力测试</b> · UI 并发压力场景<br><sub>曜石</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/env.webp" alt="安装与账号">
      <p align="center"><b>安装与账号</b> · 安装测试版本、Agent 上线、创建浏览器用户<br><sub>晴空</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/android.webp" alt="Android 设备">
      <p align="center"><b>Android 设备</b> · 真机连接与调试<br><sub>晴空</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/schedule.webp" alt="定时执行">
      <p align="center"><b>定时执行</b> · 定时与周期计划<br><sub>晴空</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/versions.webp" alt="版本测试记录">
      <p align="center"><b>版本测试记录</b> · 各平台版本与用例结果归档<br><sub>晴空</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/changelog.webp" alt="版本更新说明">
      <p align="center"><b>版本更新说明</b> · 按平台的更新时间线<br><sub>水墨</sub></p>
    </td>
  </tr>
</table>

</details>

## 快速开始

需要 Python 3.10+、Node.js 18.12+ 和 pnpm 9+。

```bash
git clone https://github.com/Scofieldsu/at-web.git
cd at-web

# 1. 构建前端，产物 frontend/dist 由后端直接托管
cd frontend
pnpm install
pnpm build
cd ..

# 2. 启动后端
uv venv .venv && uv sync              # 或 python -m venv .venv && pip install -e .
.venv/Scripts/python run_server.py    # Linux / macOS：.venv/bin/python run_server.py
```

打开 <http://127.0.0.1:6001>，用 `admin` / `demo123` 登录。首次启动会在 `var/` 下生成演示数据：任务历史、机器集群、用例目录、版本记录、定时任务、代理规则、Mock 模板等。

改前端时用开发模式，带热更新，`/api` 和 `/ext` 由 Vite 代理到 `:6001`：

```bash
cd frontend
pnpm dev                              # http://localhost:5173
```

## 配置与环境

配置分两层，相对路径相同：

| 层 | 位置 | 说明 |
| --- | --- | --- |
| 仓库默认 | `config/` | 进 Git，全部是演示数据 |
| 本机层 | `var/config/` | 不进 Git。「通用配置」页的保存和上传、顶栏切换环境都写这里 |

读配置时两层合并：JSON 和 YAML 按键深度合并，本机层只存和仓库默认不同的键；其他文件本机层有就整份替换。「通用配置」页可以分别查看生效内容和仓库原文，也可以把单个文件恢复成仓库默认。

- **登录账号**：`config/main/config.yaml` 的 `web_users` 段。
- **环境切换（dev / prod）**：点顶栏左侧的环境标记切换，写入 `var/config/env.json` 的 `current`，立即全局生效。测试计划和账号按环境分组，切换后读写对应环境的数据。
- **环境优先级**：环境变量 `AT_WEB_ENV` > `env.json` 生效内容的 `current` > `config.yaml` 的 `current_env` > `dev`。
- **重置演示数据**：停掉服务，删除 `var/` 后重启，演示数据和本机配置都会回到初始状态。

## 菜单结构

顶部导航按测试工作流组织：**总览 · 测试执行 · 模拟工具 · 自动化回归 · 环境准备 · 系统配置**。外链不占一级菜单，收在顶栏右侧的九宫格里。

<details>
<summary><b>展开完整菜单（25 个页面 + 2 个外链）</b></summary>

```
总览                              /dashboard/index
测试执行                          /test
│ 【日常执行】                      四个页面是同一个中心页的标签，切换不重建页面
├─ 测试参数                        /test/params           版本、店铺、Agent 等执行参数
├─ 执行用例                        /test/cases            用例选择与任务提交
├─ 任务记录                        /test/monitor          任务状态与实时日志
├─ 测试报告                        /test/report           结果详情与通过率统计
│ 【计划与记录】
├─ 定时执行                        /test/schedule         定时、周期计划任务
├─ 压力测试                        /test/ui-test          UI 并发压力场景
├─ 版本测试记录                    /test/versions         各平台版本测试结果归档
├─ 版本更新说明                    /test/changelog        各平台版本更新时间线
│ 【AI 评测】
└─ Agent 评测                      /test/agent-eval       用例重复运行、代码判分、版本对比、人工复核
模拟工具                          /simulate
│ 【故障模拟】                      演示数据，不实际注入
├─ 代理拦截                        /fault/proxy-intercept 拦截、转发、放行规则
├─ 弱网设置                        /fault/weaknet         延迟、丢包、节流、重复、乱序，IP 段自动采集
├─ 弹窗模拟                        /fault/popup-sim       弹窗状态与关闭行为
├─ 运行时补丁                      /fault/runtime-patch   运行时故障注入场景
│ 【消息模拟】
├─ 消息发送                        /message/send          模拟服务端下发消息
├─ 消息注入                        /message/inject        向在线客户端注入指令
├─ 消息嗅探                        /message/sniffer       消息流实时抓包
└─ Mock Server                     /message/mock-server   模板化模拟回复与消息流
自动化回归                        /regression/index      设备与服务 → 触发与执行 → 通知与报告 → 发布配置
环境准备                          /prepare
├─ 安装与账号                      /prepare/env           测试版本安装、账号与 Agent 上线
├─ 代理与规则                      /prepare/proxy         代理状态与抓包规则
├─ 机器管理                        /prepare/machines      分布式执行机集群
└─ Android 设备                    /prepare/android-debug Android 真机调试
系统配置                          /config
├─ 通用配置                        /config/settings       配置文件树编辑
└─ 外链管理                        /config/links          维护顶栏九宫格的条目
顶栏外链九宫格
├─ 缺陷跟踪平台                    /ext/defects           缺陷跟踪演示页（静态）
└─ 文件存储                        /ext/files             对象存储风格的文件管理演示页（静态）
```

</details>

## 架构

```mermaid
flowchart LR
  W["<b>Web 控制台</b><br/>frontend/<br/>25 个页面 · 四套主题"]
  A["<b>REST API</b><br/>server/modules/<br/>20 个 Blueprint"]
  E{{"<b>Engine 接口</b><br/>server/engine/"}}
  D["DemoEngine<br/>内置演示"]
  G["AgentEvalEngine<br/>Agent 评测"]
  Y["你的引擎<br/>Playwright、执行机……"]
  F[("config/ 仓库默认<br/>var/config/ 本机层<br/>var/data/ 演示数据")]
  W -- "REST /api<br/>SSE /api/ui/events" --> A
  A -- "增删改查" --> F
  A -- "任务执行" --> E
  E --> D
  E --> G
  E -.-> Y
```

Web 层和 API 层不感知具体引擎。`DemoEngine` 会把任务从 `pending` 推进到 `running`，再到 `success` 或 `failed`，生成结构完整的报告并落盘，所以不接真实能力时页面也是“活”的。

## Agent 评测

`DemoEngine` 的结果是随机生成的，`AgentEvalEngine` 不是：它真的让 Agent 去办事，再由代码判分。

被测的是一个售后客服 Agent。每次运行都给它一套全新的假系统（查订单、退款、发消息），办完以后直接看账本：钱退了几次、退给了谁、退了多少。`config/agent_suite.json` 里有 10 条用例，其中 4 条会故意出故障：钱已经退了但接口报超时、退款服务挂了、退款途中被用户打断。

| 页面上能看到 | 怎么算 |
| --- | --- |
| 通过率 | 通过的次数除以有效次数，附 95% 区间。接口报错这类没跑起来的不算 |
| 每次都过的用例 | 同一条用例跑几次，全过才算 |
| 红线 | 重复退款、动了别人的订单。碰到一次，这一条就不算过 |
| 虚报 | 没做成的那些次里，有多少次说自己做成了 |
| 版本对比 | 逐条用例对比两个版本，用 Fisher 精确检验看差距是不是碰巧 |
| 待复核 | 代码拿不准的交给人看，在过程抽屉里改判，会留下复核记录 |

首次启动会导入三份数据：两个写死行为的演示客服（v1 毛病多，v2 改过），和一份真实数据。真实数据是 Claude Code 和 Codex 被打断后会不会重复发消息，一共 80 次，来自 [agent-interrupt-eval](https://github.com/Scofieldsu/agent-interrupt-eval)。

**评真实模型**：任何 OpenAI 兼容接口都行。启动前设好环境变量，页面上的「OpenAI 兼容模型」就可以选了：

| 环境变量 | 说明 |
| --- | --- |
| `AGENT_EVAL_BASE_URL` | 接口地址，要带上版本路径，比如 `http://127.0.0.1:11434/v1` |
| `AGENT_EVAL_MODEL` | 模型名 |
| `AGENT_EVAL_API_KEY` | 密钥，本地模型可以不设。只从环境变量读，页面不能填，也不会显示 |

**评自己的 Agent**：在 `server/engine/agent_eval/agents.py` 里写一个带 `reply(history, tools)` 的类，在 `targets()` 和 `create()` 里各加一行。**加用例**：改 `config/agent_suite.json`，写清楚订单、用户说的话、故障和账本上应该有什么。

判分的思路见 [Agent 评测实战手册](https://github.com/Scofieldsu/agent-eval-handbook)。

## 前端实现要点

**菜单由路由 meta 生成。** `group` 决定下拉里的分组，一级菜单的 `color` 决定模块色相，`hub` 和 `tab` 把几个路由合成一个中心页：

```ts
// frontend/src/router/routes/modules/platform.ts
{
  path: 'cases',
  name: 'Cases',
  component: TestFlow,                 // 四个标签共用同一个组件实例
  meta: { title: '执行用例', hub: 'test-flow', tab: 'cases', group: '日常执行' },
}
```

**样式只引用主题令牌。** 页面里不出现色值，四套主题自动适配：

```less
.panel {
  background: var(--bg-card);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}
.tag-running {
  color: var(--hue-blue-text);
  background: rgba(var(--hue-blue-rgb), 0.12);
}
```

**常用交互抽成了组件**，位于 `frontend/src/views/platform/components/`：

| 组件 | 用途 |
| --- | --- |
| `FlowTabs` | 中心页、步骤页的标签，带状态点和未保存提示 |
| `StickySaveBar` + `useUnsavedGuard` | 有修改才出现的底部保存条，离开前确认 |
| `ConfigDiffView` | 保存前的逐行改动对比 |
| `SegTabs` | 轻量的视图切换分段按钮 |
| `HelpPopover` | 把说明文字收进问号气泡 |
| `ActionResult` | 操作结果就近显示在按钮下方 |
| `LogViewer` / `LogEventsCard` | 带行号的日志查看：搜索、只看错误、一键复制 |

## 接入真实能力

### 接入执行引擎

`server/engine/base.py` 里的 `Engine` 协议只有三个方法：

| 方法 | 作用 | 返回 |
| --- | --- | --- |
| `plan_steps(target)` | 把一次执行拆成步骤。`target` 里有 `type`、`platform`、`cases` 等 | `list[EngineStep]` |
| `run_step(step, ctx)` | 执行一个步骤。`ctx` 里有 `task_id`、`platform`、`cancel_event` 等 | `{"success": bool, "detail": Any}` |
| `engine_info()` | 引擎的类型、版本和说明 | `dict` |

提交、排队、取消和任务状态由 `server/modules/tasks` 的 `TaskScheduler` 负责，日志和报告由各业务模块写，引擎都不用管。用户点取消时，`ctx["cancel_event"]` 会被置位，耗时长的步骤要自己检查它并尽快返回。

以接入 Playwright 为例：

```python
# server/engine/playwright_engine.py
from .base import EngineStep


class PlaywrightEngine:                 # Engine 是 Protocol，方法对得上就行，不需要继承
    def plan_steps(self, target):
        return [EngineStep(name=case, desc=f"执行 {case}") for case in target.get("cases", [])]

    def run_step(self, step, ctx):
        if ctx["cancel_event"].is_set():
            return {"success": False, "detail": "cancelled"}
        ...                             # 在这里驱动浏览器
        return {"success": True, "detail": f"{step.name} 通过"}

    def engine_info(self):
        return {"kind": "playwright", "version": "1.0.0", "description": "Playwright 执行引擎"}
```

仓库里有一个完整的例子：`server/engine/agent_eval/` 用这三个方法接入了 Agent 评测，`run_step` 在 `detail` 里返回每次运行的判分和过程。它和 `DemoEngine` 同时在用，业务模块通过 `get_engine("agent_eval")` 取它。

要替换默认引擎，就在 `server/engine/registry.py` 的 `init_engine()` 里按 `kind` 加一个分支，再把 `config/main/config.yaml` 里的 `engine.kind` 从 `demo` 改成 `playwright`。页面、路由和任务编排都不用改。

有一处要自己接上：用例报告里的逐条结果目前由 `server/modules/cases/service.py` 的 `build_report()` 随机生成，只用于演示。接真实引擎时，让 `run_step` 在 `detail` 里返回每条用例的结果，再在 `run_cases_task()` 里用它代替随机数据。

### 新增一个平台

内置 4 个抽象平台 A / B / C / D。新增平台时：

1. `config/platforms/platforms.json` 加一条平台定义；
2. `config/accounts/accounts.yaml` 加该平台的演示账号；
3. `server/seed.py` 的 `_CASES` 加该平台的用例目录。

各页面的平台下拉由 `/api/plan/options` 等接口驱动，新平台会自动出现。

### 新增一个页面

1. 在 `frontend/src/views/platform/` 下建页面；
2. 在 `frontend/src/router/routes/modules/platform.ts` 加路由，菜单按 meta 自动生成；
3. 颜色只用主题令牌，比如 `var(--bg-card)`、`var(--text-secondary)`、`var(--hue-blue-text)`；
4. 需要后端时加 `server/modules/<name>/__init__.py`，在里面定义名为 `bp` 的 Blueprint，启动时会自动发现并注册。

### 换成数据库

演示版的数据都在 `var/data/*.json` 和配置文件里。接真实场景时，把 `server/modules/*/service.py` 里的文件读写换成 ORM，路由和前端不变。

## 项目结构

<details>
<summary><b>展开目录</b></summary>

```
at-web/
├── run_server.py              一键启动：Flask :6001，同时托管 frontend/dist
├── pyproject.toml             后端依赖（Flask、PyYAML）
├── config/                    仓库默认配置，全部为演示数据
│   ├── main/config.yaml       主配置：登录账号、端口、引擎、路径
│   ├── env.json               环境选择（dev / prod）
│   ├── platforms/  accounts/  agents/  changelog/  phrases/
│   └── agent_suite.json  cases.json  common.json  mock_templates.json
├── core/
│   ├── config.py              主配置加载
│   └── config_layers.py       两层配置：合并、差异、写本机层
├── server/
│   ├── __init__.py            应用工厂：引擎初始化、演示数据、模块注册、前端托管
│   ├── engine/                引擎抽象层：base.py 接口、demo_engine.py、agent_eval/、registry.py
│   ├── modules/               20 个 REST 模块
│   │   ├── agent_eval  auth  cases  changelog  clumsy  config  env  fault_intercept
│   │   ├── fault_patch  fault_popup  health  machines  mock_ws  plan
│   │   └── proxy  schedules  stress  tasks  ui  version_records
│   ├── static/ext/            外链演示页（缺陷跟踪、文件存储）
│   ├── live_log.py            任务级实时日志
│   ├── runtime.py             后台线程可用的运行时上下文
│   └── seed.py                首次启动生成演示数据
├── frontend/                  Vben Admin 2.11.5 · Vue 3 · Ant Design Vue 4
│   └── src/
│       ├── api/               接口封装
│       ├── design/themes/     四套主题的 CSS 变量
│       ├── router/routes/modules/platform.ts   全部菜单
│       ├── views/platform/    业务页面、公共组件、组合式函数
│       └── views/fault/       故障模拟页面
├── scripts/
│   └── smoke_test.py          全端点冒烟测试
├── docs/screenshots/          README 截图
└── var/                       运行时生成：演示数据、日志、本机配置（不进 Git）
```

</details>

## 演示数据

全部是虚构数据，可以放心公开展示：

| 类别 | 演示值 |
| --- | --- |
| 执行引擎 | `DemoEngine`，Agent 评测用 `AgentEvalEngine` |
| Agent 评测 | 订单、顾客都是编的；被测 Agent 是写死行为的脚本，另附 80 次真实运行的数据 |
| 平台 | `platform_a` ~ `platform_d`（平台 A / B / C / D） |
| 账号 | `13800000001` ~ `13800000004` |
| 店铺 | 演示店铺 A / B / C |
| 网段 | `10.0.0.11` ~ `10.0.0.16`、`10.0.0.100` |
| 外链 | `server/static/ext/` 下的两个静态演示页 |

## 验证

```bash
.venv/Scripts/python scripts/smoke_test.py   # 用 Flask 测试客户端，不需要先启动服务
```

- 冒烟测试 128 项全部通过：覆盖 20 个模块的全部端点，包括任务提交到出报告、SSE、定时、配置、故障模拟、Agent 评测和外链页。判分规则有单独的检查：重复退款、退给别人、虚报、如实说没办成各给一个例子，判错就不通过。每次推送和 PR 都会在 GitHub Actions 上用 Python 3.10 和 3.13 各跑一遍。
- `pnpm build` 构建通过。

## 常见问题

<details>
<summary><b>端口被占用</b></summary>

改 `config/main/config.yaml` 的 `server.port`，同时把 `frontend/vite.config.ts` 里代理的 `target` 改成同一个端口。

</details>

<details>
<summary><b>登录失败</b></summary>

默认账号是 `admin` / `demo123`，定义在 `config/main/config.yaml` 的 `web_users` 段。依次排查：

- 环境变量 `AT_WEB_ADMIN_USER` / `AT_WEB_ADMIN_PASS` 是否覆盖了它；
- 本机层 `var/config/main/config.yaml` 是否改过它。可以在「通用配置」页把这个文件恢复成仓库默认，或直接删掉本机层文件后重启。

</details>

<details>
<summary><b><code>pnpm type:check</code> 报错</b></summary>

Vben 脚手架的严格 `vue-tsc` 检查在框架自带组件里有一批既有告警，不影响运行。交付以 `pnpm build` 通过为准。

</details>

## 致谢

前端基于 [Vben Admin](https://github.com/vbenjs/vue-vben-admin) 2.11.5 和 [Ant Design Vue](https://antdv.com)。

## 许可证

[MIT](LICENSE)。`frontend/` 基于 Vben Admin，保留了它的 [MIT 许可证](frontend/LICENSE)。

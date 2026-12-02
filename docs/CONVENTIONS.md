# DECA 十色展厅 — 工程约定

一个纯前端的能力展示项目。React 19 + Vite 8 + TypeScript。所有视觉都由代码实时生成，**不引入任何位图、视频、图标字体或 UI 组件库**。

## 运行

开发服务器已经在跑：`http://127.0.0.1:5180/`（**不要**再启动新的 dev server）。
路由是 hash 路由：`#/`、`#/palette/3`、`#/three`、`#/ammo` …

截图检查（Playwright + 本机 Chrome 已就绪）：

```bash
node .tmp/shot.mjs "http://127.0.0.1:5180/#/palette/2" .tmp/s2.png 1440 1100
node .tmp/shot-el.mjs "http://127.0.0.1:5180/#/palette/2" ".pal-window" .tmp/s2win.png 1440 1100
node .tmp/typecheck.sh
```

## 全局设计语言

- 展厅外壳是**纯黑 + 白字**，没有任何彩色（彩色只属于展品）。
- 字体：`--font-ui`（General Sans + PingFang SC）、`--font-mono`（JetBrains Mono）、`--font-serif`（Songti SC）。
- 文案一律简体中文，界面里的数字要“像真的”（不要 100%、50%、张三李四堆砌）。
- 不用 emoji。不用「01 / 02」编号装饰除非内容真的是序列。不要把所有内容塞进同一种圆角卡片。

## 通用 CSS 变量（外壳）

`--ink-0/-1/-2/-3`、`--line`、`--line-strong`、`--text`、`--text-2`、`--text-3`、`--gutter`、`--nav-h`、`--ease-out`、`--dur-1..3`、`--font-ui`、`--font-mono`。

## 配色页（`#/palette/:id`）的契约

`PalettePage` 为每个页签注入以下变量（都在 `src/palettes/data.ts` 里定义）：

| 变量 | 含义 |
| --- | --- |
| `--p-base` | 主色，大底 |
| `--p-surface` / `--p-surface2` | 卡片面 / 次级面 |
| `--p-support` | 辅助色，卡片边框、分隔线 |
| `--p-accent` / `--p-on-accent` | 强调色 / 强调色上的文字 |
| `--p-text` / `--p-text2` / `--p-text3` | 主文 / 次文 / 弱文 |
| `--p-radius` | 该配色的圆角个性（0–18px） |
| `--p-font` / `--p-track` | 该配色的字族 / 字距 |
| `--p-ok` `--p-warn` `--p-bad` `--p-info` `--p-resource` `--p-conflict` `--p-idle` | 语义色 |

规则：

1. **颜色只能用上面的变量**。需要半透明遮罩时写 `color-mix(in srgb, var(--p-text) 8%, transparent)`，需要强调色浅底时写 `color-mix(in srgb, var(--p-accent) 14%, transparent)`。
2. 圆角统一 `var(--p-radius)` 派生：卡片用 `var(--p-radius)`，小控件用 `calc(var(--p-radius) * 0.6)`。
3. 字族继承自窗口（`--p-font`），不要在屏幕内部另设 font-family（等宽数字可以用 `var(--font-mono)`，但只在必要时）。
4. 屏幕内容放在 `.pal-window__body` 里，四周已有 padding，**不要再加外框或页边距**。
5. 演示屏是“产品界面”，不是落地页：信息密度可以高，但每一块都要有明确的信息功能。

## 屏幕组件契约

```tsx
// src/palettes/screens/s5.tsx
import type { Palette } from '../data';
import '../../styles/screen5.css';

export function Screen5({ p }: { p: Palette }) { … }
```

- 根元素 `<div className="s5">`，所有内部 class 以 `s5-` 开头，CSS 写在 `src/styles/screen5.css`。
- `index.ts` 已经接好了，**不要改**。
- 每个屏幕至少 5 个**不同的**信息块（例如：指标带 / 主图表 / 数据表 / 筛选控件 / 时间线 / 告警流 / 拓扑图），并且每块的**排版方式要不一样**（不要三张一样大的卡片）。
- 图表一律内联 SVG，坐标自己算；颜色用变量。
- 宽度自适应：≥ 1000px 时是设计稿态（内部可用 CSS grid 排 3–4 列），< 900px 塌成单列、不出现横向滚动。
- 交互可以做（tab、hover、点击切换），但不要依赖它来表达信息。

## 展品页（three / anime / tween / ammo / tsl / sc）

用 `src/components/ExhibitFrame.tsx`：

```tsx
<ExhibitFrame
  index="05" title="物理引擎" latin="Ammo.js"
  lead="一段中文说明，40 字以内。"
  meta={[{ k: '刚体', v: '64' }, { k: '求解', v: '60Hz' }]}
  stage={<Canvas />}          // 必填，撑满 .ex-stage
  hud={<>…</>}                // 可选，右上角读数
  split={<>…</>}              // 可选，左上角标题块
  dock={<>…</>}               // 可选，底部玻璃胶囊控制条（用 .ex-btn）
  notes={[{ k: 'TECHNIQUE', t: '标题', d: '一句话说明' }]}   // 4 条
/>
```

- 舞台背景纯黑，主体是 3D / 动画，不要放截图。
- 尺寸自适应 `.ex-stage` 容器；`ResizeObserver` 重算。
- 卸载时清理 RAF、监听、GPU 资源。
- `prefers-reduced-motion` 时降低或停止自动动画。

## 代码质量

- TypeScript 严格模式，`npx tsc --noEmit` 必须通过。
- 不新增 npm 依赖（three / animejs / @tweenjs/tween.js / ammo 已经就位）。
- 不修改以下共享文件：`src/main.tsx`、`src/App.tsx`、`src/styles/tokens.css`、`src/styles/base.css`、`src/styles/shell.css`、`src/styles/palette.css`、`src/palettes/data.ts`、`src/palettes/screens/index.ts`、`src/palettes/PalettePage.tsx`、`src/components/*`。
- 完成后在回复里写：改了哪些文件、截图路径、还有哪些没做。
# DECA · 十色展厅

一个纯前端的能力展示项目：**十套行业配色 × 六个实时视觉引擎**。没有一张位图、一支视频或一个 UI 组件库——你看到的每一帧，都是打开页面之后才算出来的。

![首页 · 十色光谱带与实时渲染的玻璃球](preview/home.jpg)

| 三维 · 主图全球航线 + 四个舞台 | 动作编排 · 两个界面动效 |
| --- | --- |
| ![三维](preview/three.jpg) | ![动作编排](preview/anime.jpg) |
| **配色方案 · 工业监控（实时数据）** | **配色方案 · 航运监控（实时数据）** |
| ![工业监控](preview/palette-3-live.jpg) | ![航运监控](preview/palette-7-live.jpg) |

## 启动

纯前端项目：没有后端、没有环境变量、不需要任何 API key。要求 Node.js ≥ 20（本机实测 24.18 / npm 11.16）。

```bash
npm install        # 安装依赖（react / three / animejs / @tweenjs/tween.js）
npm run dev        # 开发服务器 → http://127.0.0.1:5180/
npm run build      # 生产构建 → dist/（按路由分包）
npm run preview    # 本地预览构建产物 → http://127.0.0.1:4173/
npm run typecheck  # TypeScript 严格模式检查（提交前必须通过）
```

| 命令 | 作用 | 说明 |
| --- | --- | --- |
| `npm run dev` | Vite 开发服务器 | 端口固定 `5180`、绑定 `127.0.0.1`（见 `vite.config.ts`）；**已经在跑就不要起第二个** |
| `npm run build` | 生产构建 | 产物在 `dist/`，`target: esnext` |
| `npm run preview` | 预览产物 | 用来验证构建结果，不是开发用 |
| `npm run typecheck` | `tsc --noEmit` | 严格模式，零报错是合入前提 |

路由是 hash 路由，可直接分享（刷新不 404，任何静态服务器都能托管）：

| 路由 | 展区 |
| --- | --- |
| `#/` | 首页 · 十色光谱带 + 实时玻璃球 |
| `#/palette/1` … `#/palette/10` | 十套行业配色（每套含产品界面 + 系统说明） |
| `#/three` | 三维 · 主图全球航线 + 另外四个舞台 |
| `#/anime` `#/tween` `#/ammo` `#/tsl` `#/sc` | 动作编排 / 缓动过渡 / 物理引擎 / 表面纹理 / 声音合成 |

截图自检（需要本机 Chrome；Playwright 已在 `devDependencies`）：

```bash
node .tmp/shot.mjs    "http://127.0.0.1:5180/#/three"     .tmp/three.png  1440 1000
node .tmp/shot-el.mjs "http://127.0.0.1:5180/#/palette/2" ".pal-window"    .tmp/p2.png     1440 1000
node .tmp/shot.mjs    "http://127.0.0.1:5180/#/three"     .tmp/three.png  1440 1000 full
```

> `.tmp/` 是本地脚本与截图目录，已 gitignore；换机器后按需重建这几个小脚本即可。

## 结构

```
配色方案   十套行业配色，每套一个页签；页签内是「产品界面 + 系统说明」两段
三维       五个舞台，主图是全球航线（夜地球：64 城 / 112 条大圆弧 / 流光脉冲，连线密度与脉冲速度
           可调，可拖拽旋转），其后依次是丝线光刻花（参数化丝线 + 泛光）、粒子潮汐（GPU 顶点位移）、
           棱镜隧道（纯片元着色）、点云塑形（球/环结/立方三态插值），离屏即停
动作编排   两个界面动效：结算成功（进度环→计数→对勾）、报表生长（柱状+折线+标注），
           时长/交错/缓动可改，播放头可拖（Anime.js）
缓动过渡   曲线采样、九轨对照（时长/回弹/曲线可调）、布局补间（交错可调）（Tween.js）
物理引擎   两个场景：玻璃箱（48 刚体 / 爆米花 / 慢动作）＋ 线条素描攻城
           （长按蓄力与仰角决定弹道，56 块砖由 Bullet 求解坍塌）（Ammo.js，本地 wasm）
表面纹理   六种程序化材质贴在一个代码捏出来的潮玩上（球体/锥体/胶囊拼装，无导入模型），
           可拖动旋转、点脚下小球换材质（TSL 节点着色，WebGPU / WebGL 2 双后端）
声音合成   SynthDef 语法 + Web Audio 手搓合成器与音序器（SuperCollider 风格）
```

路由是 hash 路由，可直接分享：`#/palette/7`、`#/three`、`#/sc` …

## 配色页的规则

每个页签只由三个颜色驱动，角色严格分工：

| 变量 | 角色 | 用处 |
| --- | --- | --- |
| `--p-base` | 主色 | 页面与窗口大底 |
| `--p-support` | 辅助色 | 卡片描边、分隔线、次级按钮 |
| `--p-accent` | 强调色 | 主按钮、当前值、唯一需要被看见的数 |

`src/palettes/data.ts` 把十套配色编译成同一组 CSS 自定义属性（另有 `--p-surface / --p-text / --p-radius / --p-font` 等派生令牌）。换行业只换变量，组件一行不改。

每个页签下都包含：

1. **产品界面**：按该行业的信息结构重新设计的一屏（看板 / 热力矩阵 / 波形 / 表单 / 航线图 / 漏斗 ……），每屏至少五种排版方式不同的信息块；
2. **系统说明**：色板角色、排版节奏、五套图标语言（线性 / 双色 / 粗描 / 像素 / 几何）、组件状态、三个参考案例。

## 技术取舍

- **不引入 UI 库**：所有图表、图标、拓扑、波形都是内联 SVG 或 canvas，坐标自己算。
- **按路由分包**：展厅外壳与首页首屏只加载 Three 核心；TSL（`three/webgpu`）与各展区按需载入。
- **诚实标注**：SuperCollider 展区在浏览器里不跑 scsynth，界面写明「不跑 SC Server：同一张 UGen 图，由 Web Audio 执行」；物理展区标注环面用扁圆柱碰撞体。
- **可用性**：键盘焦点可见、对比度按标准、`prefers-reduced-motion` 下停止循环动画、移动端单列不横向滚动。

## 目录

```
src/
  components/   Header · ExhibitFrame · Icon（五套笔触）· HeroPrism
  pages/        Home · PalettePage · 六个展区页
  palettes/     data.ts（十套配色）· products.ts · SpecSheet · screens/（十屏）
  styles/       tokens / base / shell / palette / exhibit / 每个展区与屏各一份
docs/CONVENTIONS.md   协作契约（给后来的人看）
```
import type { CSSProperties } from 'react';

export type PaletteCase = {
  title: string;
  org: string;
  metric: string;
  note: string;
};

export type Palette = {
  id: number;
  /** palette name as given in the brief, e.g. 雾绿 + 森林绿 + 亮绿 */
  name: string;
  /** the product it is tuned for */
  domain: string;
  /** swatch hexes, in the brief's order */
  trio: [string, string, string];
  trioRole: [string, string, string];
  base: string;
  surface: string;
  surface2: string;
  support: string;
  accent: string;
  onAccent: string;
  text: string;
  text2: string;
  text3: string;
  extra?: Record<string, string>;
  mode: 'dark' | 'light';
  radius: number;
  /** per-palette typographic personality */
  display: 'grotesk' | 'mono' | 'serif' | 'condensed';
  tracking: string;
  /** 3 reference cases, written as real product work */
  cases: PaletteCase[];
  /** one-sentence point of view about the palette */
  note: string;
};

const G = 'var(--font-ui)';

export const palettes: Palette[] = [
  {
    id: 1,
    name: '黑 + 透白 + 亮绿',
    domain: '暗黑可视化大屏',
    trio: ['#05070A', '#E1FFF0', '#B6FF3B'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#05070A',
    surface: 'rgba(255,255,255,0.045)',
    surface2: 'rgba(255,255,255,0.08)',
    support: 'rgba(225,255,240,0.18)',
    accent: '#B6FF3B',
    onAccent: '#06120A',
    text: '#F1F6F2',
    text2: 'rgba(232,244,236,0.66)',
    text3: 'rgba(232,244,236,0.38)',
    mode: 'dark',
    radius: 4,
    display: 'mono',
    tracking: '-0.03em',
    note: '黑色吃掉环境光，透白只做描边，亮绿专门留给“现在必须看”的那一个数。',
    cases: [
      { title: '极地观测网 · 实时大屏', org: '国家海洋预报中心', metric: '2.4M 数据点 / 60fps', note: '12 块拼接屏，一屏只讲一件事。' },
      { title: '城运指挥舱', org: '某新区城市大脑', metric: '146 路视频接入', note: '告警在 400ms 内落到值班席位。' },
      { title: '算力调度墙', org: '智算中心机房', metric: '8,192 张卡', note: '亮绿只标“待抢修”。' },
    ],
  },
  {
    id: 2,
    name: '雾绿 + 森林绿 + 亮绿',
    domain: 'HR 招聘管理后台',
    trio: ['#EDF1E8', '#2B4635', '#7FC24A'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#EDF1E8',
    surface: '#FFFFFF',
    surface2: '#F4F7EF',
    support: '#2B4635',
    accent: '#7FC24A',
    onAccent: '#0D1B0C',
    text: '#16241B',
    text2: 'rgba(22,36,27,0.66)',
    text3: 'rgba(22,36,27,0.42)',
    mode: 'light',
    radius: 14,
    display: 'grotesk',
    tracking: '-0.028em',
    note: '候选人不是数据，是名字。雾绿把页面压成纸的质地，森林绿负责有分量的边界。',
    cases: [
      { title: '青禾人才 · 招聘中台', org: '38,420 候选人', metric: '面试到 offer 缩短 41%', note: '看板按流程铺开，不按部门切割。' },
      { title: '内推与人才库', org: '1,200 员工', metric: '内推占入职 34%', note: '一人一条时间线，谁都能读。' },
      { title: '面试官日程', org: '跨 6 个时区', metric: '冲突率 0.8%', note: '时间格子代替长表格。' },
    ],
  },
  {
    id: 3,
    name: '冷白 + 银灰 + 正红',
    domain: '工业设备监控面板',
    trio: ['#F2F4F6', '#B7C0C8', '#DC1F26'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#F2F4F6',
    surface: '#FFFFFF',
    surface2: '#F7F9FA',
    support: '#B7C0C8',
    accent: '#DC1F26',
    onAccent: '#FFFFFF',
    text: '#0E1418',
    text2: 'rgba(14,20,24,0.64)',
    text3: 'rgba(14,20,24,0.42)',
    mode: 'light',
    radius: 2,
    display: 'mono',
    tracking: '-0.01em',
    note: '车间没有渐变。直角、等宽数字、一根正红，只用来指“停”。',
    cases: [
      { title: '七号压铸线 · 设备墙', org: '宁波精工', metric: '132 台设备 / 3s 刷新', note: '任何异常都不超过一次扫视。' },
      { title: '振动与温度巡检', org: '12 条产线', metric: '提前 6h 预测轴承失效', note: '波形比表格早被发现。' },
      { title: '检修排程', org: '4 班三倒', metric: '停机 -18%', note: '甘特图按班次吸附。' },
    ],
  },
  {
    id: 4,
    name: '浅灰 + 纯白 + 状态色',
    domain: '通用 SaaS 表单后台',
    trio: ['#F1F2F4', '#FFFFFF', '#2F6BFF'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#F1F2F4',
    surface: '#FFFFFF',
    surface2: '#F7F8F9',
    support: '#E3E6EA',
    accent: '#2F6BFF',
    onAccent: '#FFFFFF',
    text: '#12161C',
    text2: 'rgba(18,22,28,0.62)',
    text3: 'rgba(18,22,28,0.4)',
    extra: { success: '#12A66A', warn: '#E39A1F', danger: '#E0483F', info: '#2F6BFF' },
    mode: 'light',
    radius: 10,
    display: 'grotesk',
    tracking: '-0.024em',
    note: '表单的正确配色是“没有配色”。颜色只出现在状态里：成功、待处理、已失效。',
    cases: [
      { title: '合同审批流', org: 'SaaS 中台', metric: '17 个字段分 4 组', note: '先给结果，再给细节。' },
      { title: '团队与权限', org: '企业版', metric: '6 种角色', note: '开关即所见即所得。' },
      { title: '账单与用量', org: '自助续费', metric: '失败率 1.2%', note: '错误提示写在字段下面。' },
    ],
  },
  {
    id: 5,
    name: '银灰 + 雾白 + 功能色',
    domain: '多维度调度数据面板',
    trio: ['#E3E6E8', '#F8FAFB', '#2E6AE6'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#E3E6E8',
    surface: '#F8FAFB',
    surface2: '#EFF2F4',
    support: '#BFC7CC',
    accent: '#2E6AE6',
    onAccent: '#FFFFFF',
    text: '#1B2126',
    text2: 'rgba(27,33,38,0.62)',
    text3: 'rgba(27,33,38,0.4)',
    extra: { resource: '#0E9A93', conflict: '#D2452F', idle: '#8B96A0' },
    mode: 'light',
    radius: 7,
    display: 'grotesk',
    tracking: '-0.024em',
    note: '五个维度挤在一屏，靠的是克制：底色几乎不参与竞争，功能色各自只负责一件事。',
    cases: [
      { title: '机组排班矩阵', org: '区域电网', metric: '86 人 × 168 小时', note: '热力代替表格，冲突点自动泛红。' },
      { title: '仓配调度', org: '3 个转运中心', metric: '日均 24k 单', note: '拖拽即改派，回执可追溯。' },
      { title: '应急资源池', org: '城市应急', metric: '响应 4 分 12 秒', note: '空闲资源始终亮着。' },
    ],
  },
  {
    id: 6,
    name: '冰白 + 灰蓝 + 柠檬黄',
    domain: '轻量化数据分析界面',
    trio: ['#F3F7FA', '#A8B9C7', '#F0DF3C'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#F3F7FA',
    surface: '#FFFFFF',
    surface2: '#EDF2F7',
    support: '#A8B9C7',
    accent: '#F0DF3C',
    onAccent: '#141A20',
    text: '#0E1A24',
    text2: 'rgba(14,26,36,0.6)',
    text3: 'rgba(14,26,36,0.38)',
    mode: 'light',
    radius: 18,
    display: 'grotesk',
    tracking: '-0.03em',
    note: '柠檬黄不适合大面积；它只出现在“这一根线值得被记住”的地方。',
    cases: [
      { title: '增长拆解器', org: '订阅制产品', metric: '7 个维度即时下钻', note: '一次点击，一张图。' },
      { title: '实验结论页', org: 'A/B 平台', metric: '置信度 98.4%', note: '把统计量翻译成人话。' },
      { title: '留存曲线对比', org: '移动端', metric: 'D7 留存 +3.1pt', note: '淡色描边，黄色点睛。' },
    ],
  },
  {
    id: 7,
    name: '深蓝灰 + 冷灰 + 亮橙',
    domain: '航运物流监控场景',
    trio: ['#152231', '#4C6474', '#FF7A1C'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#152231',
    surface: '#1B2A3A',
    surface2: '#22313F',
    support: '#4C6474',
    accent: '#FF7A1C',
    onAccent: '#1A0F04',
    text: '#E9F0F5',
    text2: 'rgba(233,240,245,0.62)',
    text3: 'rgba(233,240,245,0.38)',
    mode: 'dark',
    radius: 9,
    display: 'condensed',
    tracking: '-0.03em',
    note: '深蓝灰是夜里的海。橙色只标误期的箱子，一眼就能从海面上认出来。',
    cases: [
      { title: '航线在途监控', org: '远洋集运', metric: '37 艘船 / 9 条航线', note: 'ETA 偏移用橙色缺口表达。' },
      { title: '港口吞吐看板', org: '枢纽港', metric: 'TEU 日均 8.6 万', note: '堆场按贝位着色。' },
      { title: '冷链温控预警', org: '生鲜干线', metric: '48 柜实时回传', note: '越界即刻置顶。' },
    ],
  },
  {
    id: 8,
    name: '雾绿 + 银灰 + 酸绿',
    domain: '产线 IoT 深色后台',
    trio: ['#121B18', '#A7B8B0', '#A8E42B'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#121B18',
    surface: '#18241F',
    surface2: '#1E2B25',
    support: 'rgba(167,184,176,0.34)',
    accent: '#A8E42B',
    onAccent: '#0F1A05',
    text: '#EAF3ED',
    text2: 'rgba(234,243,237,0.6)',
    text3: 'rgba(234,243,237,0.36)',
    mode: 'dark',
    radius: 4,
    display: 'grotesk',
    tracking: '-0.026em',
    note: '深色车间里，人眼对绿色最不疲劳。银灰画结构，酸绿报心跳。',
    cases: [
      { title: '注塑线 OEE 墙', org: '东莞塑胶', metric: '24 台 / 5 分钟粒度', note: '停机原因贴在柱子底部。' },
      { title: '能耗与碳排', org: '园区级', metric: '节电 11.4%', note: '同环比并排，不做切换。' },
      { title: '传感器健康度', org: '1,864 个点位', metric: '离线 3 个', note: '离线用空心点。' },
    ],
  },
  {
    id: 9,
    name: '碳黑 + 石墨灰 + 酸黄绿',
    domain: '暗黑电商 BI 看板',
    trio: ['#0B0B0B', '#33333A', '#C9F63C'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#0B0B0B',
    surface: '#161616',
    surface2: '#1D1D1E',
    support: '#33333A',
    accent: '#C9F63C',
    onAccent: '#0A0F02',
    text: '#F3F3F2',
    text2: 'rgba(243,243,242,0.6)',
    text3: 'rgba(243,243,242,0.36)',
    mode: 'dark',
    radius: 15,
    display: 'grotesk',
    tracking: '-0.032em',
    note: '商品图是主角，界面必须退后。石墨灰做层次，酸黄绿只奖励“涨”。',
    cases: [
      { title: '大促实时战报', org: '服饰品牌', metric: 'GMV 4,281 万', note: '每 3 秒一次滚动更新。' },
      { title: '商品结构诊断', org: '12 万 SKU', metric: '滞销占比 8.2%', note: '表格里能直接看图。' },
      { title: '渠道 ROI', org: '6 个投放平台', metric: 'ROAS 3.7', note: '差值用正负号，不用颜色堆。' },
    ],
  },
  {
    id: 10,
    name: '暖白 + 黑',
    domain: '极简轻量管理系统',
    trio: ['#F6F2EA', '#1E1B18', '#14110E'],
    trioRole: ['主色 · 承载', '辅助色 · 边框', '强调色 · 高亮'],
    base: '#F6F2EA',
    surface: '#FFFFFF',
    surface2: '#EFEAE0',
    support: '#1E1B18',
    accent: '#14110E',
    onAccent: '#F7F3EB',
    text: '#131110',
    text2: 'rgba(19,17,16,0.58)',
    text3: 'rgba(19,17,16,0.36)',
    extra: { success: '#2A2622', warn: '#6C6359', danger: '#14110E', info: '#14110E' },
    mode: 'light',
    radius: 0,
    display: 'serif',
    tracking: '-0.012em',
    note: '两种颜色足够。剩下的全交给字号、字距和留白。',
    cases: [
      { title: '稿件工作台', org: '独立编辑部', metric: '3 人 / 日均 42 稿', note: '没有一张卡片是圆角的。' },
      { title: '项目台账', org: '设计事务所', metric: '68 个在做项目', note: '分隔线代替边框。' },
      { title: '订阅与发票', org: '轻量后台', metric: '1 屏完成', note: '黑色按钮，全年只出现一次。' },
    ],
  },
];

export function paletteStyle(p: Palette): CSSProperties {
  return {
    ['--p-base' as string]: p.base,
    ['--p-surface' as string]: p.surface,
    ['--p-surface2' as string]: p.surface2,
    ['--p-support' as string]: p.support,
    ['--p-accent' as string]: p.accent,
    ['--p-on-accent' as string]: p.onAccent,
    ['--p-text' as string]: p.text,
    ['--p-text2' as string]: p.text2,
    ['--p-text3' as string]: p.text3,
    ['--p-radius' as string]: `${p.radius}px`,
    ['--p-font' as string]: p.display === 'mono' ? `var(--font-mono), ${G}` : p.display === 'serif' ? `var(--font-serif)` : G,
    ['--p-track' as string]: p.tracking,
    ['--p-ok' as string]: p.extra?.success ?? (p.mode === 'dark' ? '#66E39B' : '#12A66A'),
    ['--p-warn' as string]: p.extra?.warn ?? (p.mode === 'dark' ? '#F2C14E' : '#E39A1F'),
    ['--p-bad' as string]: p.extra?.danger ?? (p.mode === 'dark' ? '#FF6B5E' : '#DC1F26'),
    ['--p-info' as string]: p.extra?.info ?? p.accent,
    ['--p-resource' as string]: p.extra?.resource ?? p.accent,
    ['--p-conflict' as string]: p.extra?.conflict ?? '#D2452F',
    ['--p-idle' as string]: p.extra?.idle ?? p.text3,
  } as CSSProperties;
}
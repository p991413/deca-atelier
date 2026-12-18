export type Module = {
  path: string;
  name: string;
  latin: string;
  desc: string;
  /** what is actually being demonstrated, in plain words */
  detail: string;
};

export const modules: Module[] = [
  {
    path: '/palette',
    name: '配色方案',
    latin: 'Palette',
    desc: '十套行业配色，十个真正跑起来的产品界面。',
    detail: '主色铺底、辅助色收边、强调色只落在动作上。',
  },
  {
    path: '/three',
    name: '三维',
    latin: 'Three.js',
    desc: '五个画布：丝线光刻花、粒子潮汐、旋度流丝、点云塑形、全球航线。',
    detail: 'WebGL2 · 物理材质 · 泛光后处理',
  },
  {
    path: '/anime',
    name: '动作编排',
    latin: 'Anime.js',
    desc: '一条时间轴，编排上百个图形元件。',
    detail: 'SVG 路径描边 · 交错延迟 · 可拖拽播放头',
  },
  {
    path: '/tween',
    name: '缓动过渡',
    latin: 'Tween.js',
    desc: '把运动拆成曲线，再把它拧到刚刚好。',
    detail: '真实缓动函数采样 · 九宫格对照',
  },
  {
    path: '/ammo',
    name: '物理引擎',
    latin: 'Ammo.js',
    desc: '重力、碰撞、摩擦与反弹，全部算真的。',
    detail: 'Bullet 2.0 WASM · 刚体与约束',
  },
  {
    path: '/tsl',
    name: '表面纹理',
    latin: 'TSL Textures',
    desc: '不贴一张图，用代码长出一块木头和一块大理石。',
    detail: 'TSL 节点着色 · 程序化噪声 · 三平面映射',
  },
  {
    path: '/sc',
    name: '声音合成',
    latin: 'SuperCollider',
    desc: '声音不是素材，是算出来的波形。',
    detail: 'SynthDef 语法 · 包络与滤波器 · 频谱可视化',
  },
  {
    path: '/math',
    name: '函数图谱',
    latin: 'MathPlot',
    desc: '安全解析数学表达式，实时渲染多条 2D 曲线或 3D 曲面。',
    detail: '零 eval 递归下降 · 多函数叠加 · 时间变量 t 动画',
  },
];

export const moduleByPath = (p: string) => modules.find((m) => p === m.path || p.startsWith(`${m.path}/`));
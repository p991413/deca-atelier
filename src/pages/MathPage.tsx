import { useMemo, useRef, useState } from 'react';
import { ExhibitFrame } from '../components/ExhibitFrame';
import {
  Function2DStage,
  Function3DStage,
  MiniPlotThumb,
  type CompiledItem,
  type FnItem,
  type Style3D,
} from '../components/FunctionStage';
import { compileExpr } from '../lib/mathExpr';
import '../styles/math.css';

const PALETTE = ['#8fd9ff', '#ffd2a8', '#9effc6', '#cfa8ff', '#ff8fb8'];

type Preset = {
  name: string;
  mode: '3d' | '2d';
  domain: number;
  exprs: string[];
};

const PRESETS: Preset[] = [
  {
    name: '水波干涉 × 马鞍面',
    mode: '3d',
    domain: 4.5,
    exprs: ['1.35 * sin(r * 2.1 - t * 2.2) / (1 + 0.16 * r^2)', '0.11 * (x^2 - y^2) - 1.3'],
  },
  {
    name: '蛋托驻波 × 抛物碗',
    mode: '3d',
    domain: 4.5,
    exprs: ['0.78 * sin(x * 1.3 + t * 1.2) * cos(y * 1.3)', '0.09 * (x^2 + y^2) - 1.45'],
  },
  {
    name: '高斯峰谷 × 涟漪面',
    mode: '3d',
    domain: 4,
    exprs: [
      '2.1 * exp(-((x - 1.1)^2 + y^2) * 0.55) - 1.6 * exp(-((x + 1.2)^2 + y^2) * 0.65)',
      '0.35 * cos(x + y - t)',
    ],
  },
  {
    name: '墨西哥草帽 × 切面',
    mode: '3d',
    domain: 4.5,
    exprs: ['2.2 * (1 - 0.38 * r^2) * exp(-0.22 * r^2)', '0.28 * sin(x * 0.8 + t)'],
  },
  {
    name: '傅里叶方波逼近',
    mode: '2d',
    domain: 6,
    exprs: [
      '1.5 * (sin(x - t) + sin(3*(x - t))/3 + sin(5*(x - t))/5 + sin(7*(x - t))/7)',
      '1.5 * sin(x - t)',
    ],
  },
  {
    name: '阻尼振荡与包络线',
    mode: '2d',
    domain: 6,
    exprs: [
      '2.4 * exp(-0.22 * abs(x)) * cos(3.2 * x - t * 2.4)',
      '2.4 * exp(-0.22 * abs(x))',
      '-2.4 * exp(-0.22 * abs(x))',
    ],
  },
  {
    name: '双频拍频调制',
    mode: '2d',
    domain: 6,
    exprs: ['2.0 * sin(x * 2.4 - t * 1.5) * cos(x * 0.45)', '2.0 * cos(x * 0.45)', '-2.0 * cos(x * 0.45)'],
  },
  {
    name: '激活函数与渐近线',
    mode: '2d',
    domain: 4.5,
    exprs: ['2.0 / (1 + exp(-x)) - 1.0', 'tanh(x)', 'max(0, x * 0.45)'],
  },
];

const TOKENS_3D = ['sin(', 'cos(', 'sqrt(', 'exp(', 'abs(', 'r', 'x^2 + y^2', 'pi', 't'];
const TOKENS_2D = ['sin(', 'cos(', 'tan(', 'exp(', 'abs(', 'sqrt(', 'tanh(', 'x^2', 'pi', 't'];

let uid = 100;
const nextId = () => `fn-${++uid}`;

export function MathPage() {
  const [mode, setMode] = useState<'3d' | '2d'>('3d');
  const [style3d, setStyle3d] = useState<Style3D>('hybrid');
  const [animate, setAnimate] = useState(true);
  const [domain, setDomain] = useState(4.5);
  const [fps, setFps] = useState(60);
  const [resetTick, setResetTick] = useState(0);

  const [items3d, setItems3d] = useState<FnItem[]>([
    { id: 'f3-1', expr: '1.35 * sin(r * 2.1 - t * 2.2) / (1 + 0.16 * r^2)', color: PALETTE[0], visible: true },
    { id: 'f3-2', expr: '0.11 * (x^2 - y^2) - 1.3', color: PALETTE[1], visible: true },
  ]);

  const [items2d, setItems2d] = useState<FnItem[]>([
    { id: 'f2-1', expr: '2.4 * exp(-0.22 * abs(x)) * cos(3.2 * x - t * 2.4)', color: PALETTE[0], visible: true },
    { id: 'f2-2', expr: '2.4 * exp(-0.22 * abs(x))', color: PALETTE[1], visible: true },
    { id: 'f2-3', expr: '-2.4 * exp(-0.22 * abs(x))', color: PALETTE[2], visible: true },
  ]);

  const focusedId = useRef<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const items = mode === '3d' ? items3d : items2d;
  const setItems = mode === '3d' ? setItems3d : setItems2d;

  const compiled: CompiledItem[] = useMemo(() => {
    const vars = mode === '3d' ? ['x', 'y', 'r', 't'] : ['x', 't'];
    return items.map((it) => {
      const res = compileExpr(it.expr, vars);
      return res.ok ? { ...it, fn: res.fn, error: null } : { ...it, fn: null, error: res.error };
    });
  }, [items, mode]);

  const activeCount = compiled.filter((it) => it.visible && it.fn !== null).length;

  const updateExpr = (id: string, expr: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, expr } : it)));
  };

  const toggleVisible = (id: string) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, visible: !it.visible } : it)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((it) => it.id !== id)));
  };

  const addItem = () => {
    if (items.length >= PALETTE.length) return;
    const used = new Set(items.map((it) => it.color));
    const color = PALETTE.find((c) => !used.has(c)) ?? PALETTE[items.length % PALETTE.length];
    const sample =
      mode === '3d'
        ? ['0.6 * cos(x - y + t)', '0.45 * sin(x * y * 0.5)'][items.length % 2]
        : ['sin(x + t)', '0.4 * x * cos(x)'][items.length % 2];
    const id = nextId();
    setItems((prev) => [...prev, { id, expr: sample, color, visible: true }]);
    focusedId.current = id;
  };

  const insertToken = (tok: string) => {
    const targetId = focusedId.current && items.some((it) => it.id === focusedId.current) ? focusedId.current : items[0]?.id;
    if (!targetId) return;
    const el = inputRefs.current[targetId];
    if (el) {
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const next = el.value.slice(0, start) + tok + el.value.slice(end);
      updateExpr(targetId, next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + tok.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      const cur = items.find((it) => it.id === targetId);
      if (cur) updateExpr(targetId, cur.expr + tok);
    }
  };

  const loadPreset = (preset: Preset) => {
    setMode(preset.mode);
    setDomain(preset.domain);
    const list: FnItem[] = preset.exprs.map((expr, i) => ({
      id: nextId(),
      expr,
      color: PALETTE[i % PALETTE.length],
      visible: true,
    }));
    if (preset.mode === '3d') setItems3d(list);
    else setItems2d(list);
    focusedId.current = list[0]?.id ?? null;
    setResetTick((v) => v + 1);
  };

  return (
    <ExhibitFrame
      index="08"
      title="函数图谱"
      latin="MathPlot"
      lead="安全解析数学表达式，实时同屏渲染多条 2D 曲线或 3D 曲面。支持隐式乘法（如 2x、3sin(x)）与时间变量 t 动态演化。"
      meta={[
        { k: '激活', v: `${activeCount} 条` },
        { k: '定义域', v: `[-${domain}, ${domain}]` },
        { k: '模式', v: mode === '3d' ? '3D WebGL 2' : '2D Canvas' },
      ]}
      hud={
        <>
          <span>函数 <b>{activeCount}</b></span>
          <span>域 <b>±{domain}</b></span>
          <span>FPS <b>{fps}</b></span>
        </>
      }
      split={
        <>
          <b>{mode === '3d' ? '多曲面叠加' : '多曲线对照'}</b>
          {mode === '3d'
            ? '双变量 z = f(x, y, t) 实时生成网格与正交等高线，可任意拖拽旋转观察交线。'
            : '单变量 y = f(x, t) 自适应采样与渐近线断点识别，鼠标悬停实时读取多条函数值。'}
        </>
      }
      stage={
        <>
          {mode === '3d' ? (
            <Function3DStage
              items={compiled}
              domain={domain}
              style3d={style3d}
              animate={animate}
              resetTick={resetTick}
              onFps={setFps}
            />
          ) : (
            <Function2DStage
              items={compiled}
              domain={domain}
              animate={animate}
              resetTick={resetTick}
              onFps={setFps}
            />
          )}
          <div className="fn-tip">
            {mode === '3d' ? '拖动旋转 · 滚轮缩放 · 下方编辑多条函数' : '拖动平移 · 滚轮缩放 · 悬停读取函数值'}
          </div>
        </>
      }
      dock={
        <>
          <button className="ex-btn" data-on={mode === '3d'} onClick={() => setMode('3d')}>3D 曲面</button>
          <button className="ex-btn" data-on={mode === '2d'} onClick={() => setMode('2d')}>2D 曲线</button>
          {mode === '3d' && (
            <>
              <span className="ex-dock__label">样式</span>
              {([
                ['融合', 'hybrid'],
                ['曲面', 'surface'],
                ['线框', 'wire'],
              ] as [string, Style3D][]).map(([l, v]) => (
                <button key={v} className="ex-btn" data-on={style3d === v} onClick={() => setStyle3d(v)}>{l}</button>
              ))}
            </>
          )}
          <button className="ex-btn" data-on={animate} onClick={() => setAnimate((v) => !v)}>动态 t</button>
          <button className="ex-btn" onClick={() => setResetTick((v) => v + 1)}>重置视角</button>
        </>
      }
      extra={
        <div className="fn-wrap">
          <section className="fn-panel wrap" aria-label="多函数表达式编辑器">
            <div className="fn-panel__head">
              <div className="fn-panel__title">
                <h2>函数输入台</h2>
                <span>{mode === '3d' ? '变量可用 x, y, r, t · 如 sin(r*2 - t)' : '变量可用 x, t · 如 2sin(x) + cos(3x)'}</span>
              </div>
              <div className="fn-panel__tools">
                <span className="fn-tool-label">定义域</span>
                {[3, 4.5, 6, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className="fn-chip"
                    data-on={domain === d}
                    onClick={() => setDomain(d)}
                  >
                    ±{d}
                  </button>
                ))}
                <button
                  type="button"
                  className="fn-add"
                  onClick={addItem}
                  disabled={items.length >= PALETTE.length}
                >
                  + 添加函数
                </button>
              </div>
            </div>

            <div className="fn-rows">
              {compiled.map((it, idx) => (
                <div className="fn-row" key={it.id} data-invalid={Boolean(it.error)}>
                  <button
                    type="button"
                    className="fn-eye"
                    data-vis={it.visible}
                    onClick={() => toggleVisible(it.id)}
                    aria-label={it.visible ? '隐藏该函数' : '显示该函数'}
                    title={it.visible ? '点击隐藏' : '点击显示'}
                  >
                    <span style={{ background: it.color }} />
                  </button>
                  <span className="fn-sig">
                    {mode === '3d' ? `z${idx + 1}(x,y) =` : `f${idx + 1}(x) =`}
                  </span>
                  <input
                    ref={(el) => { inputRefs.current[it.id] = el; }}
                    className="fn-input"
                    value={it.expr}
                    spellCheck={false}
                    autoComplete="off"
                    onFocus={() => { focusedId.current = it.id; }}
                    onChange={(e) => updateExpr(it.id, e.target.value)}
                    placeholder={mode === '3d' ? '输入 3D 函数，如 sin(x) * cos(y)' : '输入 2D 函数，如 sin(x) + cos(2x)'}
                    aria-label={`函数 ${idx + 1} 表达式`}
                  />
                  {it.error && <span className="fn-err">{it.error}</span>}
                  {items.length > 1 && (
                    <button
                      type="button"
                      className="fn-del"
                      onClick={() => removeItem(it.id)}
                      aria-label="删除函数"
                      title="删除"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="fn-tokens">
              <span className="fn-tokens__k">快捷输入</span>
              {(mode === '3d' ? TOKENS_3D : TOKENS_2D).map((tok) => (
                <button key={tok} type="button" className="fn-tok" onClick={() => insertToken(tok)}>
                  {tok}
                </button>
              ))}
            </div>
          </section>

          <section className="fn-gallery-sec wrap" aria-label="经典函数图鉴">
            <div className="fn-panel__head">
              <div className="fn-panel__title">
                <h2>经典多函数图鉴</h2>
                <span>点击任意卡片，一键载入上方舞台并支持继续改写</span>
              </div>
            </div>
            <div className="fn-gallery">
              {PRESETS.map((p) => (
                <button key={p.name} type="button" className="fn-card" onClick={() => loadPreset(p)}>
                  <div className="fn-card__top">
                    <span className="fn-card__name">{p.name}</span>
                    <span className="fn-card__badge">{p.mode.toUpperCase()} · {p.exprs.length} 条</span>
                  </div>
                  <MiniPlotThumb mode={p.mode} exprs={p.exprs} colors={PALETTE} />
                  <span className="fn-card__expr">{p.exprs.join('  |  ')}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      }
      notes={[
        { k: 'PARSER', t: '零 eval 递归下降', d: '手写词法与语法树编译器解析表达式，支持 2x、3sin(x) 隐式乘法与全角符号容错，输入错误不崩画布。' },
        { k: 'SURFACE', t: '动态网格与等高线', d: '3D 曲面实时计算高程着色与顶点法线，叠加正交等高线框，支持多函数同屏穿透交叠。' },
        { k: 'CURVE', t: '渐近线断点识别', d: '2D 画布对 tan(x) 等跳跃奇点自动断笔，避免拉出贯穿屏幕的伪垂直线，悬停同步读取各曲线精确值。' },
        { k: 'TIME', t: '时间变量 t 驱动', d: '任意表达式写入 t 即可变成行波或驻波动画，不写 t 则自动退化为静态几何供细致观察。' },
      ]}
    />
  );
}

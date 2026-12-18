/* ─────────────────────────────────────────────────────────────
   安全数学表达式解析器与编译器（递归下降，不使用 eval / Function）
   支持：+ - * / % ^、隐式乘法（2x / 3sin(x) / x(x+1)）、括号、
   常数（pi / e / tau）、常用初等函数与全角符号自动规整。
   ───────────────────────────────────────────────────────────── */

export type CompiledExpr = (vars: Record<string, number>) => number;

export type ParseResult =
  | { ok: true; fn: CompiledExpr }
  | { ok: false; error: string };

type Token =
  | { t: 'num'; v: number; pos: number }
  | { t: 'id'; v: string; pos: number }
  | { t: 'op'; v: string; pos: number }
  | { t: 'lp'; pos: number }
  | { t: 'rp'; pos: number }
  | { t: 'comma'; pos: number };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const FUNCS_1: Record<string, (a: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  abs: Math.abs,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  fract: (a) => a - Math.floor(a),
};

const FUNCS_2: Record<string, (a: number, b: number) => number> = {
  pow: Math.pow,
  min: Math.min,
  max: Math.max,
  atan2: Math.atan2,
  hypot: Math.hypot,
  mod: (a, b) => ((a % b) + b) % b,
  step: (edge, x) => (x < edge ? 0 : 1),
};

const FUNCS_3: Record<string, (a: number, b: number, c: number) => number> = {
  clamp: (x, lo, hi) => Math.min(hi, Math.max(lo, x)),
  smoothstep: (e0, e1, x) => {
    const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  },
  mix: (a, b, t) => a + (b - a) * t,
};

function normalizeSource(raw: string): string {
  return raw
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[，]/g, ',')
    .replace(/[＋]/g, '+')
    .replace(/[－—–]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/π/g, 'pi')
    .trim();
}

function tokenize(src: string): { ok: true; tokens: Token[] } | { ok: false; error: string } {
  const rawTokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      const start = i;
      let seenDot = ch === '.';
      i++;
      while (i < src.length && (/[0-9]/.test(src[i]) || (!seenDot && src[i] === '.'))) {
        if (src[i] === '.') seenDot = true;
        i++;
      }
      // 科学计数法 e.g. 1e-3
      if (i < src.length && (src[i] === 'e' || src[i] === 'E') && /[0-9+-]/.test(src[i + 1] ?? '')) {
        i++;
        if (src[i] === '+' || src[i] === '-') i++;
        while (i < src.length && /[0-9]/.test(src[i])) i++;
      }
      const num = Number(src.slice(start, i));
      if (!Number.isFinite(num)) return { ok: false, error: `数字格式无效 "${src.slice(start, i)}"` };
      rawTokens.push({ t: 'num', v: num, pos: start });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const start = i;
      i++;
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) i++;
      rawTokens.push({ t: 'id', v: src.slice(start, i).toLowerCase(), pos: start });
      continue;
    }
    if ('+-*/%^'.includes(ch)) {
      rawTokens.push({ t: 'op', v: ch, pos: i });
      i++;
      continue;
    }
    if (ch === '(') {
      rawTokens.push({ t: 'lp', pos: i });
      i++;
      continue;
    }
    if (ch === ')') {
      rawTokens.push({ t: 'rp', pos: i });
      i++;
      continue;
    }
    if (ch === ',') {
      rawTokens.push({ t: 'comma', pos: i });
      i++;
      continue;
    }
    return { ok: false, error: `不支持的字符 "${ch}"` };
  }

  // 插入隐式乘法：num/rp 后跟 id/lp/num；或变量 id 后跟 lp/num/id（函数名后跟 lp 除外）
  const out: Token[] = [];
  const isFunc = (name: string) => name in FUNCS_1 || name in FUNCS_2 || name in FUNCS_3;

  for (let k = 0; k < rawTokens.length; k++) {
    const cur = rawTokens[k];
    if (k > 0) {
      const prev = rawTokens[k - 1];
      const prevEndsAtom =
        prev.t === 'num' ||
        prev.t === 'rp' ||
        (prev.t === 'id' && !(cur.t === 'lp' && isFunc(prev.v)));
      const curStartsAtom = cur.t === 'num' || cur.t === 'id' || cur.t === 'lp';
      if (prevEndsAtom && curStartsAtom) {
        out.push({ t: 'op', v: '*', pos: cur.pos });
      }
    }
    out.push(cur);
  }

  return { ok: true, tokens: out };
}

export function compileExpr(raw: string, allowedVars: string[]): ParseResult {
  const src = normalizeSource(raw);
  if (!src) return { ok: false, error: '请输入函数表达式' };

  const lex = tokenize(src);
  if (!lex.ok) return lex;
  const tokens = lex.tokens;
  const varSet = new Set(allowedVars);
  let idx = 0;

  const peek = () => tokens[idx];
  const consume = () => tokens[idx++];

  function parseAddSub(): CompiledExpr {
    let left = parseMulDiv();
    while (peek()?.t === 'op' && (peek() as { v: string }).v.match(/^[+-]$/)) {
      const op = (consume() as { v: string }).v;
      const right = parseMulDiv();
      const l = left;
      left = op === '+' ? (v) => l(v) + right(v) : (v) => l(v) - right(v);
    }
    return left;
  }

  function parseMulDiv(): CompiledExpr {
    let left = parseUnary();
    while (peek()?.t === 'op' && (peek() as { v: string }).v.match(/^[*\/%]$/)) {
      const op = (consume() as { v: string }).v;
      const right = parseUnary();
      const l = left;
      if (op === '*') left = (v) => l(v) * right(v);
      else if (op === '/') left = (v) => l(v) / right(v);
      else left = (v) => l(v) % right(v);
    }
    return left;
  }

  function parseUnary(): CompiledExpr {
    if (peek()?.t === 'op' && ((peek() as { v: string }).v === '+' || (peek() as { v: string }).v === '-')) {
      const op = (consume() as { v: string }).v;
      const inner = parseUnary();
      return op === '-' ? (v) => -inner(v) : inner;
    }
    return parsePow();
  }

  function parsePow(): CompiledExpr {
    const base = parsePrimary();
    if (peek()?.t === 'op' && (peek() as { v: string }).v === '^') {
      consume();
      const exp = parseUnary();
      return (v) => Math.pow(base(v), exp(v));
    }
    return base;
  }

  function parsePrimary(): CompiledExpr {
    const tok = peek();
    if (!tok) throw new Error('表达式不完整');

    if (tok.t === 'num') {
      consume();
      const val = tok.v;
      return () => val;
    }

    if (tok.t === 'lp') {
      consume();
      const inner = parseAddSub();
      if (peek()?.t !== 'rp') throw new Error('缺少右括号 ")"');
      consume();
      return inner;
    }

    if (tok.t === 'id') {
      consume();
      const name = tok.v;

      if (peek()?.t === 'lp') {
        consume();
        const args: CompiledExpr[] = [];
        if (peek()?.t !== 'rp') {
          args.push(parseAddSub());
          while (peek()?.t === 'comma') {
            consume();
            args.push(parseAddSub());
          }
        }
        if (peek()?.t !== 'rp') throw new Error(`函数 ${name}(...) 缺少右括号`);
        consume();

        if (name in FUNCS_1) {
          if (args.length !== 1) throw new Error(`${name}() 需要 1 个参数`);
          const fn = FUNCS_1[name];
          const a0 = args[0];
          return (v) => fn(a0(v));
        }
        if (name in FUNCS_2) {
          if (args.length !== 2) throw new Error(`${name}() 需要 2 个参数`);
          const fn = FUNCS_2[name];
          const [a0, a1] = args;
          return (v) => fn(a0(v), a1(v));
        }
        if (name in FUNCS_3) {
          if (args.length !== 3) throw new Error(`${name}() 需要 3 个参数`);
          const fn = FUNCS_3[name];
          const [a0, a1, a2] = args;
          return (v) => fn(a0(v), a1(v), a2(v));
        }
        throw new Error(`未知函数 "${name}"`);
      }

      if (name in CONSTANTS) {
        const c = CONSTANTS[name];
        return () => c;
      }
      if (varSet.has(name)) {
        return (v) => v[name] ?? 0;
      }
      throw new Error(`未知变量 "${name}"（可用：${allowedVars.join(', ')}）`);
    }

    throw new Error('语法错误，请检查运算符或括号');
  }

  try {
    const fn = parseAddSub();
    if (idx < tokens.length) {
      return { ok: false, error: '存在多余的符号或括号' };
    }
    return { ok: true, fn };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '表达式解析失败' };
  }
}

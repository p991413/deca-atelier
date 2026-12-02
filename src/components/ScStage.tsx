import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { RefObject } from 'react';
import '../styles/sc.css';

/* ──────────────────────────────────────────────────────────────
   声音合成 / SuperCollider
   ------------------------------------------------------------------
   页面里没有 scsynth。下面这套引擎不解释 SC 字节码，而是把同一个
   UGen 图（振荡器 → 滤波器 → 包络 → 母线 → 混响）交给 Web Audio
   逐样本执行。SC 只作为写法的说明书。
   ────────────────────────────────────────────────────────────── */

export type ScTimbre = 'pluck' | 'pad' | 'bell';

export type ScApi = {
  start: () => void;
  stop: () => void;
  setBpm: (bpm: number) => void;
  setTimbre: (t: ScTimbre) => void;
  setReverb: (on: boolean) => void;
  setTune: (t: ScTuneId) => void;
};

export type ScHudRefs = {
  sr: RefObject<HTMLElement | null>;
  step: RefObject<HTMLElement | null>;
  db: RefObject<HTMLElement | null>;
  meter: RefObject<HTMLElement | null>;
};

export const SC_BPMS = [80, 110, 140] as const;
export const SC_TIMBRES: { id: ScTimbre; label: string }[] = [
  { id: 'pluck', label: '\\pluck' },
  { id: 'pad', label: '\\pad' },
  { id: 'bell', label: '\\bell' },
];

/** 8 个音高：D 大调，卡农就在这套音上走 */
const NOTES = [
  { name: 'D3', midi: 50, hz: 146.83 },
  { name: 'E3', midi: 52, hz: 164.81 },
  { name: 'F#3', midi: 54, hz: 185.0 },
  { name: 'G3', midi: 55, hz: 196.0 },
  { name: 'A3', midi: 57, hz: 220.0 },
  { name: 'B3', midi: 59, hz: 246.94 },
  { name: 'C#4', midi: 61, hz: 277.18 },
  { name: 'D4', midi: 62, hz: 293.66 },
] as const;

type Hit = readonly [row: number, vel: number];

export type ScTuneId = 'canon' | 'song' | 'penta';

export type ScTune = {
  id: ScTuneId;
  label: string;
  note: string;
  /** 每段多少步（一步 = 1/8 音符） */
  steps: number;
  /** 整首曲子按段推进，每段是一张 24/48 步的谱 */
  sections: readonly (readonly (readonly Hit[])[])[];
  /** 每段卷帘标尺上的和弦标记 */
  chords: readonly { at: number; name: string }[];
  /** 从哪一段开始播（默认 0；卡农直接进高潮） */
  start?: number;
};

/* ── 卡农：D–A–Bm–F#m–G–D–G–A，每个和弦 6 步；八段层层加声部 ── */
const BASS = [0, 4, 5, 2, 3, 0, 3, 4];              // D3 A3 B3 F#3 G3 D3 G3 A3
const CHORD: [number, number][] = [
  [2, 4], [6, 1], [7, 2], [4, 6], [5, 7], [2, 4], [5, 7], [6, 1],
];
const CANON_CHORDS = ['D', 'A', 'Bm', 'F#m', 'G', 'D', 'G', 'A'] as const;
const SUBJECT = [7, 6, 5, 4, 3, 2, 3, 4];           // D4 C#4 B3 A3 G3 F#3 G3 A3
const SUBJECT_LOW = [4, 2, 0, 6, 5, 4, 5, 6];       // 主题低三度

type Block = [Hit[], Hit[], Hit[], Hit[], Hit[], Hit[]];

/** 把「每小节 8 个和弦的事件表」拼成一段 */
function buildSection(fill: (i: number) => Block): Hit[][] {
  const out: Hit[][] = [];
  for (let i = 0; i < 8; i += 1) out.push(...fill(i));
  return out;
}

const RAW_SECTIONS: Hit[][][] = [
  // 1 · 序：只有低音与内声
  buildSection((i) => [
    [[BASS[i], 0.9]],
    [],
    [[CHORD[i][0], 0.42], [CHORD[i][1], 0.36]],
    [],
    [[BASS[i], 0.62]],
    [],
  ]),
  // 2 · 主题一进入
  buildSection((i) => [
    [[BASS[i], 0.92]],
    [[CHORD[i][0], 0.4]],
    [[SUBJECT[i], 0.8]],
    [],
    [[CHORD[i][1], 0.46], [BASS[i], 0.5]],
    [[SUBJECT[i], 0.55]],
  ]),
  // 3 · 第二声部：低三度主题叠在主题一上
  buildSection((i) => [
    [[BASS[i], 0.95]],
    [[SUBJECT_LOW[i], 0.6], [CHORD[i][0], 0.4]],
    [[SUBJECT[i], 0.78], [CHORD[i][1], 0.38]],
    [],
    [[SUBJECT_LOW[i], 0.5], [BASS[i], 0.55]],
    [[SUBJECT[i], 0.5]],
  ]),
  // 4 · 八分跑动
  buildSection((i): Block => {
    const c = CHORD[i];
    return [
      [[BASS[i], 0.88], [c[0], 0.4]],
      [[c[0], 0.5], [BASS[i], 0.38]],
      [[c[1], 0.5]],
      [[c[0], 0.44]],
      [[c[1], 0.5], [BASS[i], 0.42]],
      [[SUBJECT[i], 0.58]],
    ];
  }),
  // 5 · 三声部齐奏
  buildSection((i) => [
    [[BASS[i], 0.95], [CHORD[i][0], 0.5]],
    [[CHORD[i][1], 0.55]],
    [[SUBJECT[i], 0.82], [CHORD[i][0], 0.45]],
    [[SUBJECT_LOW[i], 0.55]],
    [[CHORD[i][1], 0.55], [BASS[i], 0.6]],
    [[SUBJECT[i], 0.6], [SUBJECT_LOW[i], 0.45]],
  ]),
  // 6 · 变奏：旋律上移，低音走切分
  buildSection((i) => [
    [[BASS[i], 0.9]],
    [[SUBJECT[i], 0.55], [CHORD[i][1], 0.4]],
    [[BASS[i], 0.45]],
    [[SUBJECT_LOW[i], 0.66], [CHORD[i][0], 0.42]],
    [[CHORD[i][1], 0.5], [SUBJECT[i], 0.5]],
    [[CHORD[i][0], 0.42]],
  ]),
  // 7 · 再现：主题回到最高声部，伴奏加密
  buildSection((i) => [
    [[BASS[i], 0.98], [CHORD[i][0], 0.5]],
    [[CHORD[i][1], 0.5], [SUBJECT[i], 0.5]],
    [[SUBJECT[i], 0.85]],
    [[CHORD[i][0], 0.5], [SUBJECT_LOW[i], 0.5]],
    [[CHORD[i][1], 0.55], [BASS[i], 0.6]],
    [[SUBJECT[i], 0.6], [CHORD[i][0], 0.4]],
  ]),
  // 8 · 收束：只留低音与最后的和弦
  buildSection((i) => [
    [[BASS[i], 0.9]],
    [],
    [[CHORD[i][0], 0.36], [CHORD[i][1], 0.32]],
    [],
    i === 7 ? [[0, 0.85], [2, 0.6], [4, 0.55]] : [[BASS[i], 0.5]],
    [],
  ]),
];

/** 播放顺序：「再现」（原第 7 段）排到第 1 段，点播放那一秒就是高潮 */
const SECTION_ORDER = [6, 4, 5, 3, 1, 2, 0, 7];
const SECTIONS: Hit[][][] = SECTION_ORDER.map((k) => RAW_SECTIONS[k]);

/* ── 《落泪》：F#m 调（与 D 大调同调号），Bm–F#m–D–Bm，136 BPM ── */
const SONG_CHORDS = ['Bm', 'F#m', 'D', 'Bm'] as const;
const SONG_BASS = [5, 2, 7, 5];
const SONG_CHORD: [number, number][] = [
  [7, 2], [4, 6], [2, 4], [7, 2],
];
/** 主歌动机：B–C#–D–C#–B–A–F#（第一句“我真的特别爱你”的走向） */
const SONG_MEL = [5, 6, 7, 6, 5, 4, 2, 4];

function buildSongSection(variant: number): Hit[][] {
  const out: Hit[][] = [];
  for (let rep = 0; rep < 2; rep += 1) {
    SONG_CHORDS.forEach((_, i) => {
      const b = SONG_BASS[i];
      const c = SONG_CHORD[i];
      const m = variant === 0 ? SONG_MEL[i] : SONG_MEL[(i + 4) % 8];
      out.push([[b, 0.95]]);
      out.push([[m, 0.7], [c[0], 0.4]]);
      out.push([]);
      out.push([[b, 0.45], [c[1], 0.4]]);
      out.push([[m, 0.66]]);
      out.push([[c[0], 0.45], [b, 0.42]]);
    });
  }
  return out;
}

const PENTA: readonly (readonly Hit[])[] = [
  [[0, 0.95], [5, 0.55]],
  [],
  [[4, 0.6]],
  [],
  [[6, 0.62]],
  [[5, 0.58]],
  [],
  [[3, 0.66]],
  [[2, 0.9], [5, 0.55]],
  [],
  [[7, 0.66]],
  [[4, 0.6]],
  [[6, 0.64]],
  [],
  [[5, 0.58]],
  [[7, 0.7]],
  [[3, 0.92], [6, 0.5]],
  [],
  [[7, 0.68]],
  [[5, 0.58]],
  [[4, 0.62], [0, 0.8]],
  [],
  [[6, 0.64]],
  [[5, 0.56]],
];

const CANON_CHORD_MARKS = CANON_CHORDS.map((name, i) => ({ at: i * 6, name }));
const SONG_CHORD_MARKS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ at: i * 6, name: SONG_CHORDS[i % 4] }));

export const SC_TUNES: ScTune[] = [
  {
    id: 'canon',
    label: '卡农',
    note: 'D 大调 · 八段层层加声部，约 1 分 45 秒',
    steps: 48,
    sections: SECTIONS,
    chords: CANON_CHORD_MARKS,
  },
  {
    id: 'song',
    label: '落泪',
    note: '《落泪》动机 · F#m · Bm–F#m–D–Bm · 四段',
    steps: 48,
    sections: [buildSongSection(0), buildSongSection(1), buildSongSection(0), buildSongSection(1)],
    chords: SONG_CHORD_MARKS,
  },
  { id: 'penta', label: '分解', note: '同一套音上的分解和弦', steps: PENTA.length, sections: [PENTA], chords: [] },
];

const tuneById = (id: ScTuneId) => SC_TUNES.find((t) => t.id === id) ?? SC_TUNES[0];

const VOICE: Record<ScTimbre, { label: string; rows: [string, string][] }> = {
  pluck: {
    label: '\\pluck',
    rows: [
      ['attack', '0.006 s'],
      ['decay', '0.38 s'],
      ['filter', 'RLPF · Q 6.2'],
      ['sub', '−12 st · 0.22'],
    ],
  },
  pad: {
    label: '\\pad',
    rows: [
      ['attack', '0.70 s'],
      ['release', '1.50 s'],
      ['filter', 'RLPF · Q 1.4'],
      ['detune', '±7 cent'],
    ],
  },
  bell: {
    label: '\\bell',
    rows: [
      ['attack', '0.004 s'],
      ['tail', '2.00 s'],
      ['ratio', '2.76 : 1'],
      ['index', '6.5f → .25f'],
    ],
  },
};

const CHAIN: Record<ScTimbre, string[]> = {
  pluck: ['Saw.ar(freq) + Sub', 'RLPF(f×8.5 → 2f, Q 6.2)', '× Env.perc(.006, .38)', 'Out.ar(0)'],
  pad: ['2× Saw.ar(±7 ct)', 'RLPF(2.4k, Q 1.4) + LFO', '× Env(.7 / 1.5)', 'Out.ar(0)'],
  bell: ['SinOsc(f + SinOsc(2.76f)·I)', 'I: 6.5f → .25f', '× Env.perc(.004, 2.0)', 'Out.ar(0)'],
};

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const MASTER_GAIN = 0.55; // 低于 0.6，母线再挂一级压缩兜底

/* ───────────────────────────── 音频引擎 ───────────────────────────── */

type Voice = { when: number; stop: (t: number) => void };

class ScSynth {
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;

  private bus: GainNode | null = null;
  private send: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private mono = new Uint8Array(2048);

  private bpm = 110;
  private timbre: ScTimbre = 'pluck';
  private tune: ScTuneId = 'canon';
  private running = false;
  private timer = 0;
  private nextTime = 0;
  private nextStep = 0;
  private nextSection = 0;
  private queue: { step: number; time: number }[] = [];
  private head: { step: number; time: number } | null = null;
  private voices = new Set<Voice>();

  get stepDur() {
    return 60 / this.bpm / 2; // 一步 = 八分音符
  }

  isRunning() {
    return this.running;
  }

  ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext({ latencyHint: 'interactive' });

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 9;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;

    const master = ctx.createGain();
    master.gain.value = MASTER_GAIN;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.74;

    const bus = ctx.createGain();
    bus.gain.value = 0.9;

    const conv = ctx.createConvolver();
    conv.buffer = this.makeIR(ctx, 2.2, 2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    const send = ctx.createGain();
    send.gain.value = 1;

    bus.connect(comp);
    bus.connect(send);
    send.connect(conv);
    conv.connect(wet);
    wet.connect(comp);
    comp.connect(master);
    master.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.analyser = analyser;
    this.bus = bus;
    this.send = send;
    this.noise = this.makeNoise(ctx);
    return ctx;
  }

  /** 程序生成的脉冲响应：衰减噪声 + 几个早期反射，不加载任何外部文件 */
  private makeIR(ctx: AudioContext, seconds: number, decay: number) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const pre = Math.floor(rate * 0.012);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i += 1) {
        if (i < pre) {
          d[i] = 0;
          continue;
        }
        const t = (i - pre) / (len - pre);
        const n = Math.random() * 2 - 1;
        lp = lp * 0.34 + n * 0.66;
        d[i] = lp * Math.pow(1 - t, decay);
      }
      [0.019, 0.033, 0.051, 0.071].forEach((tap, k) => {
        const idx = pre + Math.floor((tap + ch * 0.003) * rate);
        if (idx < len) d[idx] += (k % 2 ? -0.55 : 0.55) * Math.pow(0.82, k);
      });
    }
    return buf;
  }

  private makeNoise(ctx: AudioContext) {
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return buf;
  }

  setBpm(bpm: number) {
    this.bpm = bpm;
  }

  setTimbre(t: ScTimbre) {
    this.timbre = t;
  }

  setTune(t: ScTuneId) {
    this.tune = t;
    this.nextStep = 0;
    this.nextSection = tuneById(t).start ?? 0;
  }

  section() {
    return this.nextSection;
  }

  setReverb(on: boolean) {
    if (!this.ctx || !this.send) return;
    this.send.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.08);
  }

  private launch(
    sources: AudioScheduledSourceNode[],
    when: number,
    stopAt: number,
    nodes: AudioNode[],
  ) {
    const rec: Voice = {
      when,
      stop: (t) => {
        for (const s of sources) {
          try {
            s.stop(t);
          } catch {
            /* 已经停过 */
          }
        }
      },
    };
    this.voices.add(rec);
    for (const s of sources) {
      try {
        s.start(when);
        s.stop(stopAt);
      } catch {
        /* ignore */
      }
    }
    const last = sources[sources.length - 1];
    if (!last) return;
    last.onended = () => {
      for (const s of sources) {
        try {
          s.disconnect();
        } catch {
          /* ignore */
        }
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          /* ignore */
        }
      }
      this.voices.delete(rec);
    };
  }

  /** 拨弦：锯齿 + 八度下三角，低通截止快速下扫，Q 6.2 留一点鼻音 */
  private pluck(freq: number, when: number, vel: number) {
    const ctx = this.ctx!;
    const amp = ctx.createGain();
    amp.gain.value = 0;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 6.2;
    lp.frequency.setValueAtTime(Math.min(freq * 8.5, 11000), when);
    lp.frequency.exponentialRampToValueAtTime(Math.max(freq * 2, 280), when + 0.22);

    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.value = freq;

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = freq / 2;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.22;

    saw.connect(lp);
    sub.connect(subGain);
    subGain.connect(lp);
    lp.connect(amp);
    amp.connect(this.bus!);
    amp.connect(this.send!);

    const peak = 0.52 * vel;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(peak, when + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.38);

    this.launch([saw, sub], when, when + 0.44, [amp, lp, subGain]);
  }

  /** 铺底：两个微失谐锯齿 + 八度下三角，0.7s 起音，低通有慢速摆动 */
  private pad(freq: number, when: number, vel: number) {
    const ctx = this.ctx!;
    const amp = ctx.createGain();
    amp.gain.value = 0;

    const cut = Math.min(freq * 6, 4200);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 1.4;
    lp.frequency.setValueAtTime(cut * 0.55, when);
    lp.frequency.linearRampToValueAtTime(cut, when + 1.1);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.19 + Math.random() * 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = cut * 0.22;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    const a = ctx.createOscillator();
    a.type = 'sawtooth';
    a.frequency.value = freq;
    a.detune.value = -7;
    const b = ctx.createOscillator();
    b.type = 'sawtooth';
    b.frequency.value = freq;
    b.detune.value = 8;

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = freq / 2;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.3;

    a.connect(lp);
    b.connect(lp);
    sub.connect(subGain);
    subGain.connect(lp);
    lp.connect(amp);
    amp.connect(this.bus!);
    amp.connect(this.send!);

    const gate = Math.max(0.9, this.stepDur * 3.4);
    const peak = 0.24 * vel;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(peak, when + 0.7);
    amp.gain.setValueAtTime(peak, when + gate);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + gate + 1.5);

    this.launch(
      [a, b, sub, lfo],
      when,
      when + gate + 1.6,
      [amp, lp, lfoGain, subGain],
    );
  }

  /** 钟：FM，2.76 的不谐和比 + 一段噪声敲击，指数长尾 */
  private bell(freq: number, when: number, vel: number) {
    const ctx = this.ctx!;
    const amp = ctx.createGain();
    amp.gain.value = 0;

    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.value = freq;

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = freq * 2.76;
    const idx = ctx.createGain();
    idx.gain.setValueAtTime(freq * 6.5, when);
    idx.gain.exponentialRampToValueAtTime(freq * 0.22, when + 1.4);
    mod.connect(idx);
    idx.connect(car.frequency);

    const click = ctx.createBufferSource();
    click.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(freq * 5.2, 9000);
    bp.Q.value = 2.2;
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.28 * vel, when);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);

    car.connect(amp);
    click.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(amp);
    amp.connect(this.bus!);
    amp.connect(this.send!);

    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.linearRampToValueAtTime(0.4 * vel, when + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + 2.0);

    this.launch([car, mod, click], when, when + 2.06, [amp, idx, bp, clickGain]);
  }

  trigger(row: number, when?: number, vel = 0.85) {
    const ctx = this.ensure();
    const at = when ?? ctx.currentTime + 0.006;
    const freq = midiHz(NOTES[row].midi);
    if (this.timbre === 'pad') this.pad(freq, at, vel);
    else if (this.timbre === 'bell') this.bell(freq, at, vel);
    else this.pluck(freq, at, vel);
  }

  private tick = () => {
    const ctx = this.ctx;
    if (!ctx || !this.running) return;
    // 后台标签页定时器被节流，就多排一点，靠音频时钟自己走
    const horizon = ctx.currentTime + (document.hidden ? 1.2 : 0.16);
    let guard = 0;
    while (this.nextTime < horizon && guard < 64) {
      guard += 1;
      const tune = tuneById(this.tune);
      const step = this.nextStep;
      const section = tune.sections[this.nextSection] ?? [];
      for (const [row, vel] of section[step] ?? []) this.trigger(row, this.nextTime, vel);
      this.queue.push({ step, time: this.nextTime });
      if (this.queue.length > 96) this.queue.shift();
      this.nextTime += this.stepDur;
      this.nextStep = (step + 1) % tune.steps;
      if (this.nextStep === 0) this.nextSection = (this.nextSection + 1) % tune.sections.length;
    }
  };

  start() {
    const ctx = this.ensure();
    if (ctx.state !== 'running') void ctx.resume();
    this.running = true;
    this.queue = [];
    this.head = null;
    this.nextStep = 0;
    this.nextSection = tuneById(this.tune).start ?? 0;
    this.nextTime = Math.max(ctx.currentTime + 0.06, this.nextTime);
    window.clearInterval(this.timer);
    this.timer = window.setInterval(this.tick, 25);
    this.tick();
  }

  stop() {
    this.running = false;
    window.clearInterval(this.timer);
    this.timer = 0;
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.queue = [];
    for (const v of Array.from(this.voices)) {
      if (v.when > now - 0.01) v.stop(now + 0.004);
    }
  }

  /** 视觉时钟：以 AudioContext.currentTime 为准，不用 setInterval 计数 */
  clock() {
    const ctx = this.ctx;
    if (!ctx) return null;
    const now = ctx.currentTime;
    while (this.queue.length && this.queue[0].time <= now) {
      this.head = this.queue.shift() ?? null;
    }
    if (!this.head) return null;
    const dur = this.stepDur;
    return {
      step: this.head.step,
      phase: Math.min(1, Math.max(0, (now - this.head.time) / dur)),
      dur,
    };
  }

  level() {
    const a = this.analyser;
    if (!a) return -60;
    const n = this.mono.length;
    a.getByteTimeDomainData(this.mono);
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const v = (this.mono[i] - 128) / 128;
      sum += v * v;
    }
    return Math.max(-60, 20 * Math.log10(Math.sqrt(sum / n) + 1e-7));
  }

  dispose() {
    this.stop();
    const ctx = this.ctx;
    this.ctx = null;
    this.analyser = null;
    this.bus = null;
    this.send = null;
    this.voices.clear();
    if (ctx) void ctx.close();
  }
}

/* ───────────────────────────── 画面渲染 ───────────────────────────── */

const SCOPE_SPLIT = 0.56; // 与 sc.css 里 .sc-cap--b 的 top 保持一致
const BARS = 88;
const ACCENT = '#9ad7ff';

function drawScopeGrid(g: CanvasRenderingContext2D, w: number, h: number) {
  g.save();
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(255,255,255,0.07)';
  g.beginPath();
  for (const f of [0.18, 0.34, 0.66, 0.82]) {
    const y = Math.round(h * f) + 0.5;
    g.moveTo(0, y);
    g.lineTo(w, y);
  }
  g.stroke();

  g.strokeStyle = 'rgba(255,255,255,0.19)';
  g.beginPath();
  const mid = Math.round(h / 2) + 0.5;
  g.moveTo(0, mid);
  g.lineTo(w, mid);
  g.stroke();

  g.strokeStyle = 'rgba(255,255,255,0.1)';
  g.beginPath();
  for (let i = 0; i <= 12; i += 1) {
    const x = Math.round((w * i) / 12) + 0.5;
    g.moveTo(x, h - 12);
    g.lineTo(x, h - 5);
  }
  g.stroke();

  g.font = '7.5px "JetBrains Mono", ui-monospace, monospace';
  g.fillStyle = 'rgba(255,255,255,0.26)';
  g.textBaseline = 'alphabetic';
  g.fillText('+1', 6, h * 0.28);
  g.fillText('0', 6, h * 0.51);
  g.fillText('-1', 6, h * 0.75);
  g.fillText('0', 6, h - 0.5);
  g.textAlign = 'right';
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillText('2048 sample · 42.7 ms', w - 6, h - 0.5);
  g.restore();
}

function drawSpecGrid(g: CanvasRenderingContext2D, w: number, top: number, h: number) {
  g.save();
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(255,255,255,0.17)';
  g.beginPath();
  const base = Math.round(top + h) - 13.5;
  g.moveTo(0, base);
  g.lineTo(w, base);
  g.stroke();

  g.strokeStyle = 'rgba(255,255,255,0.09)';
  g.beginPath();
  for (let i = 1; i < 4; i += 1) {
    const y = Math.round(top + ((h - 13) * i) / 4) + 0.5;
    g.moveTo(0, y);
    g.lineTo(w, y);
  }
  g.stroke();

  g.font = '7.5px "JetBrains Mono", ui-monospace, monospace';
  g.fillStyle = 'rgba(255,255,255,0.24)';
  g.textBaseline = 'alphabetic';
  g.fillText('38 Hz', 6, top + h - 2);
  g.textAlign = 'right';
  g.fillText('14.6 kHz', w - 6, top + h - 2);
  g.restore();
}

type Props = {
  apiRef: RefObject<ScApi | null>;
  hud: ScHudRefs;
  playing: boolean;
  tune: ScTuneId;
  onStart?: () => void;
};

export function ScStage({ apiRef, hud, playing, tune, onStart }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rollRef = useRef<HTMLDivElement | null>(null);
  const padRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const colRefs = useRef<(SVGGElement | null)[]>([]);
  const headRef = useRef<SVGGElement | null>(null);
  const engineRef = useRef<ScSynth | null>(null);
  const timers = useRef<number[]>([]);
  const geom = useRef({ gutter: 44, stepW: 1 });

  const [started, setStarted] = useState(false);
  const [timbre, setTimbre] = useState<ScTimbre>('pluck');
  const [roll, setRoll] = useState({ w: 0, h: 0 });

  // 换曲目时把段落游标拉回该曲目的起点，避免沿用上一首的段号
  useEffect(() => {
    const next = tuneById(tune).start ?? 0;
    sectionRef.current = next;
    setSection(next);
  }, [tune]);

  const hudRef = useRef(hud);
  hudRef.current = hud;
  const startCb = useRef(onStart);
  startCb.current = onStart;

  const ensure = useCallback(() => {
    if (!engineRef.current) engineRef.current = new ScSynth();
    return engineRef.current;
  }, []);

  const flash = useCallback((i: number) => {
    const el = padRefs.current[i];
    if (!el) return;
    el.classList.add('is-hit');
    window.clearTimeout(timers.current[i]);
    timers.current[i] = window.setTimeout(() => el.classList.remove('is-hit'), 230);
  }, []);

  const hit = useCallback(
    (i: number) => {
      const engine = ensure();
      if (!engine.isRunning()) {
        engine.start();
        startCb.current?.();
      }
      engine.trigger(i);
      flash(i);
      setStarted(true);
    },
    [ensure, flash],
  );

  useImperativeHandle(
    apiRef,
    () => ({
      start() {
        ensure().start();
        setStarted(true);
      },
      stop() {
        engineRef.current?.stop();
      },
      setBpm(v: number) {
        engineRef.current?.setBpm(v);
      },
      setTune(t: ScTuneId) {
        engineRef.current?.setTune(t);
      },
      setTimbre(t: ScTimbre) {
        engineRef.current?.setTimbre(t);
        setTimbre(t);
      },
      setReverb(on: boolean) {
        engineRef.current?.setReverb(on);
      },
    }),
    [ensure],
  );

  /* 监听尺寸 */
  useEffect(() => {
    const el = rollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setRoll({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* 键盘 1–8 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > NOTES.length) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      hit(n - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hit]);

  /* 卸载：关掉 AudioContext，停掉所有节点 */
  useEffect(
    () => () => {
      for (const t of timers.current) window.clearTimeout(t);
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    [],
  );

  /* 画布 + 时钟 */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    const layer = document.createElement('canvas');
    const lg = layer.getContext('2d');
    if (!g || !lg) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vis = { w: 1, h: 1, dpr: 1, peaks: new Float32Array(BARS) };
    const timeData = new Uint8Array(2048);
    const freqData = new Uint8Array(1024);
    let lastStep = -1;
    let raf = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      vis.w = Math.max(1, Math.round(rect.width));
      vis.h = Math.max(1, Math.round(rect.height));
      vis.dpr = dpr;
      canvas.width = Math.round(vis.w * dpr);
      canvas.height = Math.round(vis.h * dpr);
      layer.width = canvas.width;
      layer.height = canvas.height;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.clearRect(0, 0, layer.width, layer.height);
      lg.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const setText = (el: HTMLElement | null | undefined, v: string) => {
      if (el && el.textContent !== v) el.textContent = v;
    };

    const frame = () => {
      raf = requestAnimationFrame(frame);
      const engine = engineRef.current;
      const analyser = engine?.analyser ?? null;
      const { w, h } = vis;
      const scopeH = Math.round(h * SCOPE_SPLIT);
      const specTop = scopeH;
      const specH = h - scopeH;

      /* —— 时钟：靠 AudioContext.currentTime 推进 —— */
      if (engine) {
        const c = engine.isRunning() ? engine.clock() : null;
        const secNow = engine.section();
        if (secNow !== sectionRef.current) {
          sectionRef.current = secNow;
          setSection(secNow);
        }
        if (c) {
          if (c.step !== lastStep) {
            lastStep = c.step;
            colRefs.current.forEach((el, i) => {
              if (!el) return;
              el.classList.toggle('is-on', i === c.step);
            });
            const sec = tuneById(tune).sections[engine.section()] ?? [];
            for (const [row] of sec[c.step] ?? []) flash(row);
            setText(hudRef.current.step.current, String(c.step + 1).padStart(2, '0'));
          }
          const head = headRef.current;
          if (head) {
            const x = geom.current.gutter + (c.step + c.phase) * geom.current.stepW;
            head.setAttribute('transform', `translate(${x.toFixed(2)},0)`);
            head.style.opacity = '1';
          }
        } else if (headRef.current) {
          headRef.current.style.opacity = '0';
        }

        const db = engine.level();
        setText(hudRef.current.db.current, db <= -59.9 ? '-∞ dB' : `${db.toFixed(1)} dB`);
        const meter = hudRef.current.meter.current;
        if (meter) {
          const v = Math.max(0, Math.min(1, (db + 60) / 60));
          meter.style.transform = `scaleX(${v.toFixed(3)})`;
        }
        setText(hudRef.current.sr.current, `${(engine.ctx?.sampleRate ?? 0) / 1000} kHz`);
      }

      /* —— 示波器 —— */
      g.clearRect(0, 0, w, h);
      drawScopeGrid(g, w, scopeH);
      drawSpecGrid(g, w, specTop, specH);

      if (analyser) analyser.getByteTimeDomainData(timeData);

      if (!engine?.isRunning()) {
        g.save();
        g.font = '8px "JetBrains Mono", ui-monospace, monospace';
        g.fillStyle = 'rgba(255,255,255,0.34)';
        g.textBaseline = 'top';
        g.fillText(analyser ? 'IDLE · 已停止' : 'STANDBY · 等待手势', 13, 9);
        g.restore();
      }

      lg.globalCompositeOperation = 'destination-out';
      lg.fillStyle = `rgba(0,0,0,${reduce ? 0.6 : 0.2})`;
      lg.fillRect(0, 0, w, scopeH);
      lg.globalCompositeOperation = 'source-over';

      const mid = scopeH / 2;
      const amp = scopeH * 0.42;
      let start = 0;
      if (analyser) {
        for (let i = 1; i < timeData.length - 1; i += 1) {
          if (timeData[i - 1] < 128 && timeData[i] >= 128) {
            start = i;
            break;
          }
        }
      }
      const pts = 720;
      const gain = 2.1; // 示波器垂直增益
      lg.beginPath();
      for (let i = 0; i < pts; i += 1) {
        const idx = (start + Math.round((i * timeData.length) / pts)) % timeData.length;
        const raw = analyser ? (timeData[idx] - 128) / 128 : 0;
        const v = Math.max(-0.94, Math.min(0.94, raw * gain));
        const x = (i / (pts - 1)) * w;
        const y = mid - v * amp;
        if (i === 0) lg.moveTo(x, y);
        else lg.lineTo(x, y);
      }
      lg.strokeStyle = analyser ? '#e9f7ff' : 'rgba(255,255,255,0.4)';
      lg.lineWidth = 1.35;
      lg.shadowColor = 'rgba(200,235,255,0.55)';
      lg.shadowBlur = analyser ? 9 : 6;
      lg.lineJoin = 'round';
      lg.lineCap = 'round';
      lg.stroke();
      lg.shadowBlur = 0;

      g.drawImage(layer, 0, 0, w, h);

      /* —— 频谱 —— */
      if (analyser) analyser.getByteFrequencyData(freqData);
      const binHz = analyser ? (analyser.context.sampleRate / 2) / freqData.length : 23.4;
      const pad = 1;
      const slot = (w - pad * 2) / BARS;
      const barW = Math.max(1, slot * 0.58);
      const baseY = specTop + specH - 13;
      const usable = specH - 26;

      g.save();
      g.beginPath();
      const peakPts: [number, number][] = [];
      for (let i = 0; i < BARS; i += 1) {
        const f0 = 38 * Math.pow(14600 / 38, i / BARS);
        const f1 = 38 * Math.pow(14600 / 38, (i + 1) / BARS);
        const b0 = Math.floor(f0 / binHz);
        const b1 = Math.max(b0 + 1, Math.ceil(f1 / binHz));
        let raw = 0;
        for (let b = b0; b < b1 && b < freqData.length; b += 1) {
          if (freqData[b] > raw) raw = freqData[b];
        }
        const v = analyser ? Math.pow(raw / 255, 1.15) : 0;
        const bh = Math.max(0, v * usable);
        const x = pad + i * slot + (slot - barW) / 2;

        if (bh > 0.6) {
          g.fillStyle = `rgba(255,255,255,${(0.1 + v * 0.5).toFixed(3)})`;
          g.fillRect(x, baseY - bh, barW, bh);
        }

        const peak = Math.max(v, vis.peaks[i] * 0.987);
        vis.peaks[i] = peak;
        peakPts.push([x + barW / 2, baseY - Math.max(0, peak * usable)]);
      }

      // 峰值保持线
      g.beginPath();
      peakPts.forEach(([x, y], i) => {
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.strokeStyle = 'rgba(154,215,255,0.72)';
      g.lineWidth = 1.1;
      g.shadowColor = 'rgba(154,215,255,0.45)';
      g.shadowBlur = 6;
      g.stroke();
      g.restore();
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [flash, tune]);

  const chain = CHAIN[timbre];
  const rollH = roll.h;
  const gutter = 44;
  const gridW = Math.max(0, roll.w - gutter);
  const tuneDef = tuneById(tune);
  const [section, setSection] = useState(0);
  const sectionRef = useRef(0);
  const safeSection = Math.min(section, tuneDef.sections.length - 1);
  const steps = tuneDef.steps;
  const stepW = gridW / steps;
  const ruler = 15;
  const rowH = Math.max(0, (rollH - ruler) / NOTES.length);
  geom.current = { gutter, stepW };

  const rollSvg = useMemo(() => {
    if (roll.w <= 0 || rollH <= 0) return null;
    return (
      <svg className="sc-roll__svg" width={roll.w} height={rollH} aria-label="步进音序，D 大调 8 个音高">
        {NOTES.map((n, r) => {
          const y = ruler + (NOTES.length - 1 - r) * rowH;
          return (
            <g key={n.name}>
              <rect
                className={r % 2 === 0 ? 'sc-roll__row' : 'sc-roll__row sc-roll__row--alt'}
                x={gutter}
                y={y}
                width={gridW}
                height={rowH}
              />
              <text className="sc-roll__label" x={gutter - 9} y={y + rowH / 2 + 3} textAnchor="end">
                {n.name}
              </text>
            </g>
          );
        })}
        {Array.from({ length: steps }, (_, i) => (
          <g
            key={i}
            ref={(el) => {
              colRefs.current[i] = el;
            }}
            transform={`translate(${gutter + i * stepW},0)`}
            className="sc-roll__col"
          >
            <rect className="sc-roll__colbg" x={0.5} y={ruler} width={stepW - 1} height={rollH - ruler} />
            {i % 8 === 0 && <line className="sc-roll__bar" x1={0.5} y1={ruler} x2={0.5} y2={rollH} />}
            {tuneDef.chords?.find((c) => c.at === i) ? (
              <text className="sc-roll__chord" x={3} y={10}>
                {tuneDef.chords.find((c) => c.at === i)?.name}
              </text>
            ) : i % 6 === 0 ? (
              <text className="sc-roll__tick" x={3} y={10}>
                {String(i + 1).padStart(2, '0')}
              </text>
            ) : null}
            {(tuneDef.sections[safeSection]?.[i] ?? []).map(([row, vel], k) => {
              const y = ruler + (NOTES.length - 1 - row) * rowH;
              return (
                <rect
                  key={k}
                  className="sc-roll__note"
                  x={stepW * 0.16}
                  y={y + rowH * 0.2}
                  width={Math.max(3, stepW * 0.68)}
                  height={Math.max(3, rowH * 0.6)}
                  rx={1.5}
                  style={{ opacity: 0.45 + vel * 0.5 }}
                />
              );
            })}
          </g>
        ))}
        <g ref={headRef} className="sc-roll__head" style={{ opacity: 0 }}>
          <line x1={0.5} y1={0} x2={0.5} y2={rollH} />
          <path d="M-3.5 0 L3.5 0 L0 5 Z" />
        </g>
      </svg>
    );
    // rollH / rowH / stepW 都由 roll 和 timbre 之间的布局决定
  }, [roll, rollH, gutter, gridW, stepW, rowH]);

  return (
    <div className="sc" data-playing={playing ? 'true' : 'false'}>
      <div className="sc-console">
        <div className="sc-chain">
          <span className="sc-chain__k">SIGNAL PATH</span>
          <ol className="sc-chain__list">
            {chain.map((n, i) => (
              <li key={n}>
                {i > 0 && <i className="sc-chain__arrow" aria-hidden="true" />}
                <span>{n}</span>
              </li>
            ))}
          </ol>
          <span className="sc-chain__m">同一张 UGen 图 · Web Audio 执行</span>
        </div>
      </div>

      <div className="sc-viz">
        <canvas ref={canvasRef} className="sc-canvas" />
        <div className="sc-cap sc-cap--a">
          <span className="sc-cap__k">A</span>
          <span className="sc-cap__t">示波器 · 时域</span>
          <span className="sc-cap__m">getByteTimeDomainData · 2048</span>
        </div>
        <div className="sc-cap sc-cap--b">
          <span className="sc-cap__k">B</span>
          <span className="sc-cap__t">频谱 · 频域</span>
          <span className="sc-cap__m">getByteFrequencyData · 88 bins · 38 Hz–14.6 kHz</span>
        </div>
      </div>

      <div className="sc-roll">
        <div className="sc-roll__bar-head">
          <span className="sc-roll__k">STEP SEQUENCER</span>
          <span className="sc-roll__m">
            第 {safeSection + 1}/{tuneDef.sections.length} 段 · {steps} 步 · 每步 <b>1/8</b>
          </span>
        </div>
        <div className="sc-roll__body" ref={rollRef}>
          {rollSvg}
        </div>
      </div>

      <div className="sc-rail">
        <div className="sc-rail__head">
          <span className="sc-rail__k">PAD MATRIX</span>
          <span className="sc-rail__m">键盘 1–8</span>
        </div>
        <div className="sc-pads">
          {NOTES.map((n, i) => (
            <button
              key={n.name}
              type="button"
              className="sc-pad"
              ref={(el) => {
                padRefs.current[i] = el;
              }}
              onPointerDown={(e) => {
                e.preventDefault();
                hit(i);
              }}
            >
              <span className="sc-pad__num">{i + 1}</span>
              <span className="sc-pad__name">{n.name}</span>
              <span className="sc-pad__hz">{n.hz.toFixed(1)}</span>
            </button>
          ))}
        </div>
        <div className="sc-voice">
          <div className="sc-voice__head">
            <span className="sc-voice__k">VOICE</span>
            <span className="sc-voice__v">{VOICE[timbre].label}</span>
          </div>
          <dl className="sc-voice__rows">
            {VOICE[timbre].rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {!started && (
        <div className="sc-veil" onClick={() => hit(0)} role="presentation">
          <button
            type="button"
            className="sc-veil__btn"
            onClick={(e) => {
              e.stopPropagation();
              hit(0);
            }}
          >
            <span className="sc-veil__ring" aria-hidden="true" />
            <span className="sc-veil__label">点击开始</span>
          </button>
          <p className="sc-veil__hint">
            浏览器要求一次手势才能创建 AudioContext · 启动后自动弹卡农
          </p>
        </div>
      )}
    </div>
  );
}
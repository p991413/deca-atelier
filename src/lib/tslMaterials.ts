import { abs, float, fract, length, mix, mx_fractal_noise_float, mx_noise_float, positionLocal, sin, smoothstep, vec3 } from 'three/tsl';

/* 六种程序化材质：颜色与粗糙度都是节点，没有一张贴图。
   页面与「潮玩」舞台共用这份定义。 */

export type Preset = {
  key: string;
  name: string;
  note: string;
  build: () => { color: unknown; roughness: unknown; metalness: number };
};

export const MATS: Preset[] = [
  {
    key: 'wood',
    name: '木纹',
    note: '年轮 = 径向距离 + 噪声扰动',
    build: () => {
      const p = positionLocal;
      const r = length(vec3(p.x, p.z, float(0)));
      const warp = mx_noise_float(p.mul(1.6)).mul(0.55);
      const rings = fract(r.mul(7.4).add(warp));
      const band = smoothstep(float(0.34), float(0.52), rings).add(smoothstep(float(0.62), float(0.86), rings)).mul(0.6);
      const grain = mx_noise_float(p.mul(vec3(26, 3.2, 26))).mul(0.18);
      const c = mix(vec3(0.17, 0.09, 0.05), vec3(0.72, 0.45, 0.22), band.add(grain).clamp());
      const roughness = mix(float(0.44), float(0.78), band);
      return { color: c, roughness, metalness: 0.0 };
    },
  },
  {
    key: 'marble',
    name: '大理石',
    note: '纹理由噪声扭折的正弦脉',
    build: () => {
      const p = positionLocal;
      const n1 = mx_fractal_noise_float(p.mul(2.6), float(4), float(2.0), float(0.55));
      const n2 = mx_fractal_noise_float(p.mul(7.4), float(3), float(2.0), float(0.5));
      const warp = sin(p.x.mul(2.2).add(p.y.mul(0.8)).add(n1.mul(5.2)));
      const vein = smoothstep(float(0.9), float(1.0), abs(warp));
      const vein2 = smoothstep(float(0.972), float(1.0), abs(sin(p.y.mul(9.0).add(n2.mul(7.5)))));
      const cloud = n2.mul(0.5).add(0.5).mul(0.12);
      const base = mix(vec3(0.95, 0.955, 0.965), vec3(0.79, 0.815, 0.845), cloud);
      const c = mix(base, vec3(0.38, 0.41, 0.45), vein.mul(0.8).add(vein2.mul(0.4)).clamp());
      return { color: c, roughness: mix(float(0.045), float(0.26), vein), metalness: 0.03 };
    },
  },
  {
    key: 'rust',
    name: '锈蚀',
    note: '噪声阈值决定氧化边界',
    build: () => {
      const p = positionLocal;
      const n = mx_fractal_noise_float(p.mul(3.1), float(5), float(2.0), float(0.6));
      const rust = smoothstep(float(0.18), float(0.62), n);
      const c = mix(vec3(0.24, 0.25, 0.27), vec3(0.62, 0.28, 0.1), rust);
      return { color: c, roughness: mix(float(0.28), float(0.92), rust), metalness: 0.35 };
    },
  },
  {
    key: 'ceramic',
    name: '陶瓷',
    note: '几乎无噪声，只留釉面渐变',
    build: () => {
      const p = positionLocal;
      const g = mx_fractal_noise_float(p.mul(0.9), float(3), float(2.0), float(0.5));
      const c = mix(vec3(0.95, 0.96, 0.97), vec3(0.74, 0.8, 0.85), g);
      return { color: c, roughness: float(0.08), metalness: 0.0 };
    },
  },
  {
    key: 'moire',
    name: '摩尔纹',
    note: '两组高频光栅的干涉',
    build: () => {
      const p = positionLocal;
      const rad = length(vec3(p.x, p.y, float(0)));
      const g1 = sin(rad.mul(46.0));
      const g2 = sin(rad.mul(51.0).add(p.y.mul(1.6)));
      const beat = g1.add(g2).mul(0.25).add(0.5);
      const c = mix(vec3(0.03, 0.035, 0.045), vec3(0.8, 0.86, 0.92), smoothstep(float(0.2), float(0.9), beat));
      return { color: c, roughness: float(0.16), metalness: 0.5 };
    },
  },
  {
    key: 'obsidian',
    name: '黑曜石',
    note: '暗色 + 锐利法线噪声',
    build: () => {
      const p = positionLocal;
      const n = mx_noise_float(p.mul(7.0));
      const c = mix(vec3(0.012, 0.014, 0.02), vec3(0.14, 0.16, 0.2), smoothstep(float(0.55), float(0.95), n));
      return { color: c, roughness: float(0.05), metalness: 0.72 };
    },
  },
];


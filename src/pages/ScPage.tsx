import { useCallback, useRef, useState } from 'react';
import { ExhibitFrame } from '../components/ExhibitFrame';
import {
  SC_BPMS,
  SC_TIMBRES,
  SC_TUNES,
  ScStage,
  type ScApi,
  type ScTimbre,
  type ScTuneId,
} from '../components/ScStage';

/** SynthDef 片段：只是写法示范，真正发声的是 ScStage 里的 Web Audio 图 */
const CODE: { n: string; t: [string, string][] }[] = [
  {
    n: '01',
    t: [
      ['SynthDef', 'k'],
      ['(', 'p'],
      ['\\pluck', 's'],
      [', { |freq, amp = 0.4|', 'p'],
    ],
  },
  {
    n: '02',
    t: [
      ['  var', 'k'],
      [' env = ', 'p'],
      ['Env.perc', 'u'],
      ['(0.006, 0.38).', 'p'],
      ['kr', 'u'],
      ['(2);', 'p'],
    ],
  },
  {
    n: '03',
    t: [
      ['  var', 'k'],
      [' sig = ', 'p'],
      ['RLPF.ar', 'u'],
      ['(', 'p'],
      ['Saw.ar', 'u'],
      ['(freq), freq * 8.5, 0.16);', 'p'],
    ],
  },
  {
    n: '04',
    t: [
      ['  ', 'p'],
      ['Out.ar', 'u'],
      ['(0, sig * env * amp);', 'p'],
    ],
  },
  { n: '05', t: [['}).add;', 'p']] },
];

export function ScPage() {
  const api = useRef<ScApi | null>(null);
  const srRef = useRef<HTMLElement | null>(null);
  const stepRef = useRef<HTMLElement | null>(null);
  const dbRef = useRef<HTMLElement | null>(null);
  const meterRef = useRef<HTMLElement | null>(null);

  const [playing, setPlaying] = useState(false);
  const [bpm, setBpm] = useState<number>(110);
  const [timbre, setTimbre] = useState<ScTimbre>('pluck');
  const [tune, setTune] = useState<ScTuneId>('canon');
  const [reverb, setReverb] = useState(true);

  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (p) api.current?.stop();
      else api.current?.start();
      return !p;
    });
  }, []);

  const pickBpm = useCallback((v: number) => {
    setBpm(v);
    api.current?.setBpm(v);
  }, []);

  const pickTimbre = useCallback((v: ScTimbre) => {
    setTimbre(v);
    api.current?.setTimbre(v);
  }, []);

  const pickTune = useCallback((v: ScTuneId) => {
    setTune(v);
    api.current?.setTune(v);
    // 每首曲子自带一个合适的默认速度：卡农 110，落泪 140（原曲约 136）
    const bpmFor = v === 'song' ? 140 : 110;
    setBpm(bpmFor);
    api.current?.setBpm(bpmFor);
  }, []);

  const toggleReverb = useCallback(() => {
    setReverb((r) => {
      api.current?.setReverb(!r);
      return !r;
    });
  }, []);

  return (
    <ExhibitFrame
      index="07"
      title="声音合成"
      latin="SuperCollider"
      lead="声音不是素材，是算出来的波形：默认这条卡农按八段推进（约 1 分 45 秒），声部一层层加进来，全部由振荡器实时合成。"
      meta={[
        { k: '曲目', v: '卡农' },
        { k: '音色', v: '3 组' },
        { k: '时钟', v: 'AudioContext' },
      ]}
      stage={
        <ScStage
          apiRef={api}
          playing={playing}
          tune={tune}
          onStart={() => setPlaying(true)}
          hud={{ sr: srRef, step: stepRef, db: dbRef, meter: meterRef }}
        />
      }
      split={
        <span className="sc-split">
          <span className="sc-split__text">
            <span className="sc-split__tag">
              <i />
              WEB AUDIO · 无 scsynth
            </span>
            <b>SynthDef 语法，浏览器内核渲染</b>
            <span className="sc-split__p">
              不跑 SC Server：同一张 UGen 图，
              <br />
              由 Web Audio 的振荡器与滤波器逐样本执行。
            </span>
          </span>
          <span className="sc-code" aria-label="SuperCollider SynthDef 示例">
            {CODE.map((row) => (
              <span className="sc-code__row" key={row.n}>
                <span className="sc-code__n">{row.n}</span>
                <code>
                  {row.t.map(([text, kind], i) => (
                    <span className={`sc-code__${kind}`} key={`${row.n}-${i}`}>
                      {text}
                    </span>
                  ))}
                </code>
              </span>
            ))}
          </span>
        </span>
      }
      hud={
        <>
          <span>
            采样率 <b ref={srRef}>—</b>
          </span>
          <span>
            当前步 <b ref={stepRef}>—</b>
          </span>
          <span>
            主输出 <b ref={dbRef}>—</b>
          </span>
          <span className="sc-hud-bar" aria-hidden="true">
            <i ref={meterRef} />
          </span>
        </>
      }
      dock={
        <>
          <button type="button" className="sc-transport" data-on={playing} onClick={toggle}>
            <span className="sc-transport__icon" aria-hidden>
              {playing ? (
                <svg width="11" height="12" viewBox="0 0 11 12"><rect x="0.5" y="0.5" width="3.4" height="11" fill="currentColor" /><rect x="7" y="0.5" width="3.4" height="11" fill="currentColor" /></svg>
              ) : (
                <svg width="11" height="12" viewBox="0 0 11 12"><path d="M1 0.6 10.2 6 1 11.4z" fill="currentColor" /></svg>
              )}
            </span>
            <span className="sc-transport__label">{playing ? '暂停' : '播放'}</span>
            <span className="sc-transport__tune">{SC_TUNES.find((t) => t.id === tune)?.label}</span>
          </button>

          <span className="ex-dock__label">曲目</span>
          {SC_TUNES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="ex-btn"
              data-on={tune === t.id}
              onClick={() => pickTune(t.id)}
              title={t.note}
            >
              {t.label}
            </button>
          ))}

          <span className="ex-dock__label">速度</span>
          {SC_BPMS.map((v) => (
            <button
              key={v}
              type="button"
              className="ex-btn sc-btn--mono"
              data-on={bpm === v}
              onClick={() => pickBpm(v)}
            >
              {v}
            </button>
          ))}
          <span className="ex-dock__label">音色</span>
          {SC_TIMBRES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="ex-btn sc-btn--mono"
              data-on={timbre === t.id}
              onClick={() => pickTimbre(t.id)}
            >
              {t.label}
            </button>
          ))}
          <button type="button" className="ex-btn" data-on={reverb} onClick={toggleReverb}>
            混响 {reverb ? '开' : '关'}
          </button>
        </>
      }
      notes={[
        {
          k: 'UGEN GRAPH',
          t: '节点图，不是指令流',
          d: 'SynthDef 描述的是节点的连接关系。浏览器里同一张图由 Oscillator、BiquadFilter、GainNode 拼成，连线顺序与 SC 一致。',
        },
        {
          k: 'ENVELOPE',
          t: '包络就是被调度的参数',
          d: '起音用 linearRamp，衰减用 exponentialRamp，全部写在音频时钟上。画面卡不卡，音符都按同一秒数落点。',
        },
        {
          k: 'REVERB',
          t: '零字节的卷积混响',
          d: '脉冲响应在启动时就地算出来：两秒衰减噪声加四次早期反射，卷积器再把它和干声相加。',
        },
        {
          k: 'CLOCK',
          t: '音频时钟是唯一时间源',
          d: '音序器只提前 0.16 秒把音符排进队列；画面用 currentTime 反推当前步与步内相位，所以播放头不会漂。',
        },
      ]}
    />
  );
}
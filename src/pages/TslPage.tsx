import { useState } from 'react';
import { MATS } from '../lib/tslMaterials';
import { ToyStage } from '../components/ToyStage';
import { ExhibitFrame } from '../components/ExhibitFrame';
import '../styles/tsl.css';

export function TslPage() {
  const [selected, setSelected] = useState(1);
  const [rough, setRough] = useState(0.5);
  const [spin, setSpin] = useState(true);
  const [backend, setBackend] = useState('…');

  return (
    <ExhibitFrame
      index="06"
      title="表面纹理"
      latin="TSL Textures"
      lead="六种材质，零张贴图：年轮、石脉、锈迹、釉面、摩尔纹与黑曜石，全部由着色器节点算出来。它们贴在同一个用代码捏的潮玩上——拖动旋转，点脚下的小球换材质。"
      meta={[{ k: '材质', v: '6' }, { k: '造型', v: '程序生成' }, { k: '渲染', v: backend }]}
      hud={<><span>BACKEND <b>{backend}</b></span><span>ROUGH <b>{rough.toFixed(2)}</b></span><span>MATERIAL <b>{MATS[selected].name}</b></span></>}
      split={<><b>潮玩材质台</b>公仔是球体、锥体与胶囊拼出来的；颜色与粗糙度都是节点，不是贴图。</>}
      stage={
        <>
          <ToyStage selected={selected} rough={rough} spin={spin} onSelect={setSelected} onRenderer={setBackend} />
          <div className="tsl-spec" key={selected}>
            <span className="tsl-spec__no">{String(selected + 1).padStart(2, '0')} / 06</span>
            <h2 className="tsl-spec__name">{MATS[selected].name}</h2>
            <p className="tsl-spec__note">{MATS[selected].note}</p>
          </div>
        </>
      }
      dock={
        <>
          {MATS.map((m, i) => (
            <button key={m.key} className="ex-btn" data-on={selected === i} onClick={() => setSelected(i)}>{m.name}</button>
          ))}
          <span className="ex-dock__label">粗糙</span>
          {[['釉', 0.18], ['中', 0.5], ['糙', 0.82]].map(([l, v]) => (
            <button key={l as string} className="ex-btn" data-on={Math.abs(rough - (v as number)) < 0.01} onClick={() => setRough(v as number)}>{l as string}</button>
          ))}
          <button className="ex-btn" data-on={spin} onClick={() => setSpin((v) => !v)}>自动旋转</button>
          <span className="ex-dock__label">拖动公仔旋转</span>
        </>
      }
      notes={[
        { k: 'SHAPE', t: '公仔是拼出来的', d: '没有导入模型：头、耳朵、口鼻、身体、手脚都是球体、锥体与胶囊，位置和缩放写死在代码里。' },
        { k: 'NODE', t: '材质是程序', d: '每个材质只有几行节点：径向距离、噪声、阈值、混合，没有一张位图。' },
        { k: 'SKIN', t: '一键换皮', d: '六份节点材质常驻内存，点小球只换引用——同一套几何，木纹、石纹、锈迹都能穿。' },
        { k: 'LIGHT', t: '三点光', d: '主光、冷补光、暖轮廓光，让暗色材质也有可读的边缘；脚下再加一层光池把它放回地面。' },
      ]}
    />
  );
}
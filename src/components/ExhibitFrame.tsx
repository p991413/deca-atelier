import type { ReactNode } from 'react';

export type Note = { k: string; t: string; d: string };

export function ExhibitFrame({
  index,
  title,
  latin,
  lead,
  meta,
  stage,
  hud,
  split,
  dock,
  notes,
  extra,
}: {
  index: string;
  title: string;
  latin: string;
  lead: string;
  meta?: { k: string; v: string }[];
  stage: ReactNode;
  hud?: ReactNode;
  split?: ReactNode;
  dock?: ReactNode;
  notes: Note[];
  extra?: ReactNode;
}) {
  return (
    <main className="ex">
      <header className="wrap ex-head">
        <div>
          <div className="ex-head__kicker">
            <i />
            展区 {index} / 07
          </div>
          <h1 className="ex-head__title">
            {title}
            <span className="ex-head__lat">{latin}</span>
          </h1>
          {split && <p className="ex-head__split">{split}</p>}
        </div>
        <div>
          <p className="ex-head__lead">{lead}</p>
          {meta && (
            <div className="ex-head__meta">
              {meta.map((m) => (
                <span key={m.k}>
                  {m.k} <b>{m.v}</b>
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      <section className="ex-stage" aria-label={`${title} 演示`}>
        {stage}
        {hud && <div className="ex-hud">{hud}</div>}
        {dock && <div className="ex-dock">{dock}</div>}
      </section>

      {extra}

      <section className="wrap">
        <div className="ex-notes">
          {notes.map((n) => (
            <div className="ex-note" key={n.k}>
              <div className="ex-note__k">{n.k}</div>
              <h2 className="ex-note__t">{n.t}</h2>
              <p className="ex-note__d">{n.d}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
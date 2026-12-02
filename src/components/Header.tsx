import { useEffect, useState } from 'react';
import { modules } from '../modules';
import type { Navigate } from '../hooks/useRoute';

export function Header({ path, navigate }: { path: string; navigate: Navigate }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [path]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const active = path === '/' ? 'home' : modules.find((m) => path.startsWith(m.path))?.path ?? '';

  const go = (p: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(p);
    setOpen(false);
  };

  return (
    <>
      <header className="nav" data-scrolled={scrolled}>
        <div className="nav__inner">
          <a className="brand" href="#/" onClick={go('/')} aria-label="DECA 首页">
            <span className="brand__mark">DECA</span>
            <span className="brand__dot" aria-hidden />
            <span className="brand__sub">十色展厅</span>
          </a>

          <nav className="nav__links" aria-label="展区导航">
            {modules.map((m) => (
              <a
                key={m.path}
                className="nav__link"
                href={`#${m.path}`}
                data-active={active === m.path}
                onClick={go(m.path)}
                aria-current={active === m.path ? 'page' : undefined}
              >
                {m.name}
                <span className="nav__lat">{m.latin}</span>
              </a>
            ))}
          </nav>

          <div className="nav__meta t-mono">
            <span>60<small> fps</small></span>
            <span aria-hidden>·</span>
            <span><b>10</b> palettes</span>
          </div>

          <button
            className="nav__burger"
            aria-label={open ? '关闭菜单' : '打开菜单'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden>
              {open ? (
                <path d="M1 1l14 10M15 1L1 11" stroke="currentColor" strokeWidth="1.2" />
              ) : (
                <path d="M0 1h16M0 6h16M0 11h16" stroke="currentColor" strokeWidth="1.2" />
              )}
            </svg>
          </button>
        </div>
      </header>

      {open && (
        <div className="mobile-menu" role="dialog" aria-label="导航">
          {modules.map((m) => (
            <a key={m.path} className="mobile-menu__item" href={`#${m.path}`} onClick={go(m.path)}>
              {m.name}
              <span>{m.latin}</span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
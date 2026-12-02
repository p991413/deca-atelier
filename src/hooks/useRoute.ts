import { useCallback, useEffect, useState } from 'react';

const read = () => {
  const h = window.location.hash.replace(/^#/, '');
  return h === '' ? '/' : h;
};

export function useRoute() {
  const [path, setPath] = useState(read);

  useEffect(() => {
    const onHash = () => setPath(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = useCallback((next: string) => {
    const target = next.startsWith('/') ? next : `/${next}`;
    if (read() === target) return;
    window.location.hash = target;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return { path, navigate };
}

export type Navigate = (path: string) => void;
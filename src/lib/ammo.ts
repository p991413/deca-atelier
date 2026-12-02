/**
 * Ammo（Bullet 的 WASM 版）单例加载器。
 *
 * 注意：ammo 工厂函数被调用后会把 window.Ammo 覆盖成「模块对象」，
 * 所以两个舞台同时加载时，后来的那个如果直接调 window.Ammo() 就会报
 * “factory is not a function”。这里统一缓存，谁先谁后都只实例化一次。
 */

let cached: any = null;
let pending: Promise<any> | null = null;

declare global {
  interface Window {
    Ammo?: unknown;
  }
}

export function loadAmmo(): Promise<any> {
  if (cached) return Promise.resolve(cached);
  if (pending) return pending;

  pending = new Promise((resolve, reject) => {
    const boot = () => {
      const g = window.Ammo;
      if (!g) {
        pending = null;
        reject(new Error('Ammo missing'));
        return;
      }
      // 已经有人实例化过：全局只剩模块对象
      if (typeof g !== 'function') {
        cached = g;
        resolve(g);
        return;
      }
      (g as () => Promise<any>)()
        .then((mod) => {
          cached = mod;
          resolve(mod);
        })
        .catch((err) => {
          pending = null;
          reject(err);
        });
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-ammo-loader]');
    if (existing) {
      if (window.Ammo) boot();
      else existing.addEventListener('load', boot, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = '/vendor/ammo/ammo.wasm.js';
    script.async = true;
    script.dataset.ammoLoader = '1';
    script.addEventListener('load', boot, { once: true });
    script.addEventListener(
      'error',
      () => {
        pending = null;
        reject(new Error('Ammo script failed'));
      },
      { once: true },
    );
    document.head.appendChild(script);
  });

  return pending;
}
/**
 * Offline PWA metadata injection, Android mobile viewport/touch polish,
 * and safe Service Worker registration (100% local, zero external URLs).
 */

let pwaInitialized = false;

function upsertMeta(name: string, content: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[name="${name}"]`,
  );
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertLink(
  rel: string,
  href: string,
  extra?: Record<string, string>,
): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector<HTMLLinkElement>(
    `link[rel="${rel}"]`,
  );
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      el.setAttribute(k, v);
    }
  }
}

export function initPwaAndMobileShell(): void {
  if (pwaInitialized || typeof window === 'undefined') return;
  pwaInitialized = true;

  try {
    document.title = 'Hanzi Tiles';

    // Android & iOS PWA / standalone viewport meta tags
    upsertMeta(
      'viewport',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
    );
    upsertMeta('theme-color', '#1E4640');
    upsertMeta('mobile-web-app-capable', 'yes');
    upsertMeta('apple-mobile-web-app-capable', 'yes');
    upsertMeta('apple-mobile-web-app-status-bar-style', 'default');
    upsertMeta('apple-mobile-web-app-title', 'Hanzi Tiles');

    // Relative local PWA manifest & SVG icons (zero external URLs)
    upsertLink('manifest', './manifest.json');
    upsertLink('icon', './icon-192.svg', {type: 'image/svg+xml'});
    upsertLink('apple-touch-icon', './icon-192.svg');

    // Mobile Android touch ergonomics & zero horizontal overflow guard
    if (!document.getElementById('hanzi-tiles-mobile-shell-css')) {
      const style = document.createElement('style');
      style.id = 'hanzi-tiles-mobile-shell-css';
      style.textContent = `
        html, body {
          margin: 0;
          padding: 0;
          width: 100%;
          max-width: 100vw;
          overflow-x: hidden;
          overscroll-behavior: none;
          background-color: #F5F1E5;
          -webkit-tap-highlight-color: transparent;
          -webkit-touch-callout: none;
          touch-action: manipulation;
        }
        button, [role="tab"], input {
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
        }
      `;
      document.head.appendChild(style);
    }
  } catch {
    // Never fail in restricted DOM sandboxes
  }

  // Register local offline Service Worker cleanly in secure/localhost contexts
  try {
    const canRegisterSw =
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');

    if (canRegisterSw) {
      const register = () => {
        navigator.serviceWorker
          .register('./sw.js', {scope: './'})
          .catch(() => {
            // Silently ignore in preview/sandbox hosts without SW headers
          });
      };
      if (document.readyState === 'complete') {
        register();
      } else {
        window.addEventListener('load', register, {once: true});
      }
    }
  } catch {
    // Gracefully ignore SW errors
  }
}

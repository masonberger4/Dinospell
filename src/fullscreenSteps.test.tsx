// @vitest-environment happy-dom
// Intent (DINO-59 plan, answer "only on the grown-ups page"): where the browser
// cannot go full screen the grown-ups page shows Home Screen steps naming that
// browser's Share route and pointing to Backup; inside a Home Screen app they hide.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Parent } from './components/Parent';
import { emptyProgress } from './engine/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAFARI26 =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const CHROME_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1';

function render(ua: string, standalone: boolean): HTMLElement {
  vi.stubGlobal('navigator', { userAgent: ua, standalone });
  const host = document.createElement('div');
  document.body.append(host);
  act(() => createRoot(host).render(<Parent progress={emptyProgress()} onChange={() => {}} onClose={() => {}} onCheck={() => {}} onUndoCheck={() => {}} />));
  return host;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('full screen steps on the grown-ups page', () => {
  it('show the Safari 26 route and the Backup pointer where full screen is not allowed', () => {
    const t = render(SAFARI26, false).querySelector('.fs-steps')?.textContent ?? '';
    expect(t).toContain('tap the ••• button');
    expect(t).toContain('Backup');
  });
  it('show the Chrome route for Chrome on iPhone', () => {
    expect(render(CHROME_IPHONE, false).querySelector('.fs-steps')?.textContent).toContain('address bar');
  });
  it('hide inside a Home Screen app', () => {
    expect(render(SAFARI26, true).querySelector('.fs-steps')).toBeNull();
  });
});

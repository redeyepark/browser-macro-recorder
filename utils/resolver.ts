// @SPEC:MACRO-001 U3, S1, N1 — selector 해석 및 element-wait (고정 delay 금지)
import { TEXT_SELECTOR_PREFIX, normalizeText } from './selector';

/** S1: step당 element 대기 timeout (ms) */
export const DEFAULT_WAIT_TIMEOUT_MS = 10_000;

/** polling 간격 (MutationObserver 보조용) */
const POLL_INTERVAL_MS = 250;

/** N1: timeout 내 element 미발견 시 발생 */
export class ElementNotFoundError extends Error {
  constructor(message = 'element not found') {
    super(message);
    this.name = 'ElementNotFoundError';
  }
}

/** 단일 selector 해석. "text=태그|텍스트" 형식과 CSS selector를 모두 지원 */
export function resolveSelector(selector: string, root: ParentNode = document): Element | null {
  if (selector.startsWith(TEXT_SELECTOR_PREFIX)) {
    const body = selector.slice(TEXT_SELECTOR_PREFIX.length);
    const separatorIndex = body.indexOf('|');
    if (separatorIndex < 0) return null;
    const tag = body.slice(0, separatorIndex);
    const text = body.slice(separatorIndex + 1);
    for (const candidate of Array.from(root.querySelectorAll(tag))) {
      if (normalizeText(candidate.textContent) === text) return candidate;
    }
    return null;
  }
  try {
    return root.querySelector(selector);
  } catch {
    // 잘못된 CSS selector는 매칭 실패로 처리하고 다음 fallback으로 넘어간다
    return null;
  }
}

/** U3: 배열 순서대로 시도하여 최초 매칭 element 반환 */
export function resolveFirst(selectors: string[], root: ParentNode = document): Element | null {
  for (const selector of selectors) {
    const el = resolveSelector(selector, root);
    if (el) return el;
  }
  return null;
}

/** S1: visible 판정 — display/visibility/hidden 속성 및 DOM 연결 여부 기준 */
export function isVisible(el: Element): boolean {
  if (!el.isConnected) return false;
  const htmlEl = el as HTMLElement;
  if (htmlEl.hidden) return false;
  const win = el.ownerDocument?.defaultView;
  if (!win) return false;
  let current: Element | null = el;
  while (current && current instanceof win.HTMLElement) {
    const style = win.getComputedStyle(current);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    current = current.parentElement;
  }
  return true;
}

/**
 * S1: element가 DOM에 존재하고 visible 상태가 될 때까지 대기.
 * MutationObserver + polling 병행, 고정 delay 없음.
 * N1: timeout 시 ElementNotFoundError로 즉시 실패.
 */
export function waitForElement(
  selectors: string[],
  timeoutMs: number = DEFAULT_WAIT_TIMEOUT_MS,
  doc: Document = document,
): Promise<Element> {
  return new Promise((resolve, reject) => {
    const tryResolve = (): Element | null => {
      const el = resolveFirst(selectors, doc);
      return el && isVisible(el) ? el : null;
    };

    const immediate = tryResolve();
    if (immediate) {
      resolve(immediate);
      return;
    }

    let settled = false;
    const observer = new MutationObserver(check);
    const interval = setInterval(check, POLL_INTERVAL_MS);
    const timer = setTimeout(() => {
      cleanup();
      reject(new ElementNotFoundError('element not found'));
    }, timeoutMs);

    function cleanup(): void {
      settled = true;
      observer.disconnect();
      clearInterval(interval);
      clearTimeout(timer);
    }

    function check(): void {
      if (settled) return;
      const el = tryResolve();
      if (el) {
        cleanup();
        resolve(el);
      }
    }

    observer.observe(doc.documentElement ?? doc, {
      childList: true,
      subtree: true,
      attributes: true,
    });
  });
}

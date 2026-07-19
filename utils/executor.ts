// @SPEC:MACRO-001 E4, S1, N1, N4 — step 실행기 (content script에서 사용)
import type { Step } from './types';
import { waitForElement, DEFAULT_WAIT_TIMEOUT_MS } from './resolver';

export interface ExecResult {
  /** password 필드 직접 입력 안내 등 사용자에게 전달할 경고 (N4) */
  warning?: string;
}

type DomWindow = Window & typeof globalThis;

function getWindow(el: Element): DomWindow {
  const win = el.ownerDocument.defaultView;
  if (!win) throw new Error('element is not attached to a window');
  return win;
}

/** click: 이벤트 dispatch (mousedown → mouseup → click) */
function performClick(el: Element): void {
  const win = getWindow(el);
  const eventInit: MouseEventInit = { bubbles: true, cancelable: true, view: win };
  el.dispatchEvent(new win.MouseEvent('mousedown', eventInit));
  el.dispatchEvent(new win.MouseEvent('mouseup', eventInit));
  if (typeof (el as HTMLElement).click === 'function') {
    (el as HTMLElement).click();
  } else {
    el.dispatchEvent(new win.MouseEvent('click', eventInit));
  }
}

/** React 등 framework 호환을 위해 native value setter로 값 설정 */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const win = getWindow(el);
  const proto =
    el instanceof win.HTMLTextAreaElement
      ? win.HTMLTextAreaElement.prototype
      : win.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
}

/** input: value 설정 후 input/change 이벤트 dispatch. password는 값 없이 안내만 (N4) */
function performInput(el: Element, step: Step): ExecResult {
  const win = getWindow(el);
  if (!(el instanceof win.HTMLInputElement) && !(el instanceof win.HTMLTextAreaElement)) {
    throw new Error('input step 대상이 입력 필드가 아닙니다');
  }
  if (step.value === undefined) {
    // N4: 값이 기록되지 않은 필드(password)는 focus만 하고 직접 입력을 안내
    el.focus();
    return { warning: 'password 필드는 값이 기록되지 않습니다. 직접 입력해 주세요.' };
  }
  el.focus();
  setNativeValue(el, step.value);
  el.dispatchEvent(new win.Event('input', { bubbles: true }));
  el.dispatchEvent(new win.Event('change', { bubbles: true }));
  return {};
}

/**
 * keypress(Enter): keydown/keyup dispatch 후 폼 제출 fallback.
 * synthetic 이벤트는 isTrusted=false라 브라우저가 기본 동작(폼 제출)을 수행하지 않으므로,
 * 페이지가 keydown을 preventDefault로 소비하지 않았고 대상이 form 내부라면
 * requestSubmit으로 실제 Enter와 같은 제출을 재현한다.
 */
function performKeypress(el: Element): void {
  const win = getWindow(el);
  const eventInit: KeyboardEventInit = {
    key: 'Enter',
    code: 'Enter',
    keyCode: 13,
    bubbles: true,
    cancelable: true,
  };
  const notPrevented = el.dispatchEvent(new win.KeyboardEvent('keydown', eventInit));
  el.dispatchEvent(new win.KeyboardEvent('keyup', eventInit));
  if (!notPrevented) return;
  const form = el.closest('form');
  if (form instanceof win.HTMLFormElement) {
    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit();
    } else {
      form.submit();
    }
  }
}

/**
 * element 대상 step 1건 실행.
 * S1: 실행 전 element-wait (timeout 기본 10초)
 * N1: 미발견 시 ElementNotFoundError throw — 호출측에서 재생 중단
 */
export async function executeStep(
  step: Step,
  timeoutMs: number = DEFAULT_WAIT_TIMEOUT_MS,
  doc: Document = document,
): Promise<ExecResult> {
  if (step.type === 'navigation') {
    throw new Error('navigation step은 background에서 처리됩니다');
  }
  const el = await waitForElement(step.selectors, timeoutMs, doc);
  switch (step.type) {
    case 'click':
      performClick(el);
      return {};
    case 'input':
      return performInput(el, step);
    case 'keypress':
      performKeypress(el);
      return {};
  }
}

// @SPEC:MACRO-001 E1, N3, N4, R5 — capture-phase 이벤트 캡처 레코더
import type { Step } from './types';
import { generateSelectors } from './selector';

export type StepCallback = (step: Step) => void;

export interface RecorderOptions {
  /** 페이지가 생성한 synthetic 이벤트(isTrusted=false) 무시 여부. 테스트에서만 false */
  requireTrusted?: boolean;
}

export interface Recorder {
  start(): void;
  stop(): void;
  isActive(): boolean;
}

type TextField = HTMLInputElement | HTMLTextAreaElement;
type DomWindow = Window & typeof globalThis;

function isTextField(target: EventTarget | null, win: DomWindow): target is TextField {
  return (
    target instanceof win.HTMLInputElement || target instanceof win.HTMLTextAreaElement
  );
}

/**
 * 사용자 액션 레코더 생성.
 * - click: capture phase에서 즉시 기록
 * - text input: 키 단위가 아니라 blur 또는 Enter 시점에 최종값 1회 기록
 * - password 필드: 값 없이 step 기록 (N4)
 * - 캡처 즉시 onStep 콜백 호출 — 로컬 버퍼링 금지 (R5)
 * - stop() 시 모든 리스너 해제 (N3)
 */
export function createRecorder(
  onStep: StepCallback,
  doc: Document = document,
  options: RecorderOptions = {},
): Recorder {
  const requireTrusted = options.requireTrusted ?? true;
  const win = doc.defaultView ?? window;
  let active = false;
  let tracking: { el: TextField; initialValue: string } | null = null;

  function isPassword(el: TextField): boolean {
    return el instanceof win.HTMLInputElement && el.type === 'password';
  }

  /** 추적 중인 입력 필드의 최종값을 input step으로 확정 기록 */
  function flushInput(): void {
    if (!tracking) return;
    const { el, initialValue } = tracking;
    if (el.value !== initialValue) {
      const step: Step = { type: 'input', selectors: generateSelectors(el) };
      if (!isPassword(el)) {
        step.value = el.value;
      }
      onStep(step);
      tracking.initialValue = el.value;
    }
  }

  function accepts(event: Event): boolean {
    return !requireTrusted || event.isTrusted;
  }

  function handleClick(event: Event): void {
    if (!accepts(event)) return;
    const target = event.target;
    if (!(target instanceof win.Element)) return;
    onStep({ type: 'click', selectors: generateSelectors(target) });
  }

  function handleFocusIn(event: Event): void {
    if (!accepts(event)) return;
    if (isTextField(event.target, win)) {
      tracking = { el: event.target, initialValue: event.target.value };
    }
  }

  function handleFocusOut(event: Event): void {
    if (!accepts(event)) return;
    if (tracking && event.target === tracking.el) {
      flushInput();
      tracking = null;
    }
  }

  function handleKeyDown(event: Event): void {
    if (!accepts(event)) return;
    const keyEvent = event as KeyboardEvent;
    if (keyEvent.key !== 'Enter') return;
    const target = event.target;
    if (!(target instanceof win.Element)) return;
    // Enter 시점에 입력 중이던 값을 먼저 확정한 뒤 keypress step 기록
    flushInput();
    onStep({ type: 'keypress', selectors: generateSelectors(target) });
  }

  function start(): void {
    if (active) return;
    active = true;
    doc.addEventListener('click', handleClick, true);
    doc.addEventListener('focusin', handleFocusIn, true);
    doc.addEventListener('focusout', handleFocusOut, true);
    doc.addEventListener('keydown', handleKeyDown, true);
  }

  function stop(): void {
    if (!active) return;
    // 녹화 중지 시점에 입력 중이던 값 유실 방지
    flushInput();
    tracking = null;
    active = false;
    doc.removeEventListener('click', handleClick, true);
    doc.removeEventListener('focusin', handleFocusIn, true);
    doc.removeEventListener('focusout', handleFocusOut, true);
    doc.removeEventListener('keydown', handleKeyDown, true);
  }

  return { start, stop, isActive: () => active };
}

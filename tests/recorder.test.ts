// @TEST:MACRO-001 E1, N3, N4, R5 — 이벤트 캡처 레코더 단위 테스트
import { describe, it, expect, beforeEach } from 'vitest';
import { createRecorder, type Recorder } from '../utils/recorder';
import type { Step } from '../utils/types';

let steps: Step[];
let recorder: Recorder | null;

beforeEach(() => {
  document.body.innerHTML = '';
  steps = [];
  recorder?.stop();
  recorder = null;
});

/** 테스트 환경의 synthetic 이벤트를 허용하는 레코더 생성 */
function startRecorder(): Recorder {
  recorder = createRecorder((step) => steps.push(step), document, {
    requireTrusted: false,
  });
  recorder.start();
  return recorder;
}

function dispatch(el: Element, event: Event): void {
  el.dispatchEvent(event);
}

describe('click 녹화 (E1)', () => {
  it('click을 selector 배열과 함께 즉시 기록한다 (R5)', () => {
    document.body.innerHTML = '<button id="btn">확인</button>';
    startRecorder();

    dispatch(document.getElementById('btn')!, new MouseEvent('click', { bubbles: true }));

    expect(steps).toHaveLength(1);
    expect(steps[0]!.type).toBe('click');
    expect(steps[0]!.selectors[0]).toBe('#btn');
  });
});

describe('text input 녹화 (키 단위가 아닌 최종값 1회 기록)', () => {
  it('focusout 시점에 최종값을 input step으로 기록한다', () => {
    document.body.innerHTML = '<input id="name" />';
    const input = document.getElementById('name') as HTMLInputElement;
    startRecorder();

    dispatch(input, new FocusEvent('focusin', { bubbles: true }));
    input.value = '최종값';
    dispatch(input, new FocusEvent('focusout', { bubbles: true }));

    expect(steps).toHaveLength(1);
    expect(steps[0]!.type).toBe('input');
    expect(steps[0]!.value).toBe('최종값');
  });

  it('값이 변하지 않았으면 input step을 기록하지 않는다', () => {
    document.body.innerHTML = '<input id="name" value="그대로" />';
    const input = document.getElementById('name') as HTMLInputElement;
    startRecorder();

    dispatch(input, new FocusEvent('focusin', { bubbles: true }));
    dispatch(input, new FocusEvent('focusout', { bubbles: true }));

    expect(steps).toHaveLength(0);
  });

  it('password 필드는 값 없이 step만 기록한다 (N4)', () => {
    document.body.innerHTML = '<input id="pw" type="password" />';
    const input = document.getElementById('pw') as HTMLInputElement;
    startRecorder();

    dispatch(input, new FocusEvent('focusin', { bubbles: true }));
    input.value = 'secret123';
    dispatch(input, new FocusEvent('focusout', { bubbles: true }));

    expect(steps).toHaveLength(1);
    expect(steps[0]!.type).toBe('input');
    expect(steps[0]!.value).toBeUndefined();
  });
});

describe('Enter 키 녹화', () => {
  it('입력 중이던 값을 먼저 확정한 뒤 keypress step을 기록한다', () => {
    document.body.innerHTML = '<input id="q" />';
    const input = document.getElementById('q') as HTMLInputElement;
    startRecorder();

    dispatch(input, new FocusEvent('focusin', { bubbles: true }));
    input.value = '검색어';
    dispatch(input, new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(steps.map((s) => s.type)).toEqual(['input', 'keypress']);
    expect(steps[0]!.value).toBe('검색어');
  });

  it('Enter가 아닌 키는 기록하지 않는다', () => {
    document.body.innerHTML = '<input id="q" />';
    startRecorder();

    dispatch(
      document.getElementById('q')!,
      new KeyboardEvent('keydown', { key: 'a', bubbles: true }),
    );

    expect(steps).toHaveLength(0);
  });
});

describe('리스너 해제 (N3)', () => {
  it('stop 이후에는 어떤 이벤트도 기록하지 않는다', () => {
    document.body.innerHTML = '<button id="btn">확인</button>';
    const rec = startRecorder();
    rec.stop();

    dispatch(document.getElementById('btn')!, new MouseEvent('click', { bubbles: true }));

    expect(steps).toHaveLength(0);
    expect(rec.isActive()).toBe(false);
  });

  it('stop 시점에 입력 중이던 값을 유실하지 않고 기록한다', () => {
    document.body.innerHTML = '<input id="name" />';
    const input = document.getElementById('name') as HTMLInputElement;
    const rec = startRecorder();

    dispatch(input, new FocusEvent('focusin', { bubbles: true }));
    input.value = '중단직전값';
    rec.stop();

    expect(steps).toHaveLength(1);
    expect(steps[0]!.value).toBe('중단직전값');
  });
});

describe('활성 상태 관리', () => {
  it('start를 중복 호출해도 이벤트를 한 번만 기록한다', () => {
    document.body.innerHTML = '<button id="btn">확인</button>';
    const rec = startRecorder();
    rec.start();

    dispatch(document.getElementById('btn')!, new MouseEvent('click', { bubbles: true }));

    expect(steps).toHaveLength(1);
    expect(rec.isActive()).toBe(true);
  });

  it('비활성 상태에서 stop을 호출해도 안전하다', () => {
    const rec = createRecorder((step) => steps.push(step), document, {
      requireTrusted: false,
    });
    expect(() => rec.stop()).not.toThrow();
    expect(rec.isActive()).toBe(false);
  });
});

describe('synthetic 이벤트 필터 (기본 requireTrusted=true)', () => {
  it('isTrusted=false 이벤트를 무시한다', () => {
    document.body.innerHTML = '<button id="btn">확인</button>';
    recorder = createRecorder((step) => steps.push(step), document);
    recorder.start();

    // 테스트 환경에서 dispatch한 이벤트는 isTrusted=false
    dispatch(document.getElementById('btn')!, new MouseEvent('click', { bubbles: true }));

    expect(steps).toHaveLength(0);
  });
});

// @TEST:MACRO-001 E4, S1, N1, N4 — step 실행기 단위 테스트
import { describe, it, expect, beforeEach } from 'vitest';
import { executeStep } from '../utils/executor';
import { ElementNotFoundError } from '../utils/resolver';
import type { Step } from '../utils/types';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('executeStep — click', () => {
  it('mousedown → mouseup → click 순서로 이벤트를 발생시킨다', async () => {
    document.body.innerHTML = '<button id="btn">확인</button>';
    const btn = document.getElementById('btn')!;
    const received: string[] = [];
    for (const type of ['mousedown', 'mouseup', 'click']) {
      btn.addEventListener(type, () => received.push(type));
    }

    const step: Step = { type: 'click', selectors: ['#btn'] };
    await executeStep(step, 500);
    expect(received).toEqual(['mousedown', 'mouseup', 'click']);
  });
});

describe('executeStep — input', () => {
  it('value를 설정하고 input/change 이벤트를 발생시킨다', async () => {
    document.body.innerHTML = '<input id="name" />';
    const input = document.getElementById('name') as HTMLInputElement;
    const received: string[] = [];
    input.addEventListener('input', () => received.push('input'));
    input.addEventListener('change', () => received.push('change'));

    const step: Step = { type: 'input', selectors: ['#name'], value: '안녕하세요' };
    const result = await executeStep(step, 500);

    expect(input.value).toBe('안녕하세요');
    expect(received).toEqual(['input', 'change']);
    expect(result.warning).toBeUndefined();
  });

  it('textarea에도 값을 설정할 수 있다', async () => {
    document.body.innerHTML = '<textarea id="memo"></textarea>';
    const step: Step = { type: 'input', selectors: ['#memo'], value: '여러 줄\n메모' };
    await executeStep(step, 500);
    expect((document.getElementById('memo') as HTMLTextAreaElement).value).toBe(
      '여러 줄\n메모',
    );
  });

  it('value가 없는 step(password)은 focus만 하고 경고를 반환한다 (N4)', async () => {
    document.body.innerHTML = '<input id="pw" type="password" />';
    const step: Step = { type: 'input', selectors: ['#pw'] };
    const result = await executeStep(step, 500);

    expect(result.warning).toContain('password');
    expect((document.getElementById('pw') as HTMLInputElement).value).toBe('');
  });

  it('입력 필드가 아닌 대상이면 오류를 던진다', async () => {
    document.body.innerHTML = '<button id="btn">확인</button>';
    const step: Step = { type: 'input', selectors: ['#btn'], value: 'x' };
    await expect(executeStep(step, 500)).rejects.toThrow('입력 필드가 아닙니다');
  });
});

describe('executeStep — keypress', () => {
  it('Enter keydown/keyup 이벤트를 발생시킨다', async () => {
    document.body.innerHTML = '<input id="name" />';
    const input = document.getElementById('name')!;
    const received: string[] = [];
    input.addEventListener('keydown', (e) => received.push(`keydown:${(e as KeyboardEvent).key}`));
    input.addEventListener('keyup', (e) => received.push(`keyup:${(e as KeyboardEvent).key}`));

    const step: Step = { type: 'keypress', selectors: ['#name'] };
    await executeStep(step, 500);
    expect(received).toEqual(['keydown:Enter', 'keyup:Enter']);
  });

  it('form 내부 요소에서 keydown이 소비되지 않으면 폼을 제출한다', async () => {
    document.body.innerHTML = '<form><input id="q" name="q" /></form>';
    const form = document.querySelector('form')!;
    let submitted = false;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitted = true;
    });

    const step: Step = { type: 'keypress', selectors: ['#q'] };
    await executeStep(step, 500);
    expect(submitted).toBe(true);
  });

  it('페이지가 keydown을 preventDefault로 소비하면 폼을 제출하지 않는다', async () => {
    document.body.innerHTML = '<form><input id="q" name="q" /></form>';
    const input = document.getElementById('q')!;
    input.addEventListener('keydown', (e) => e.preventDefault());
    const form = document.querySelector('form')!;
    let submitted = false;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitted = true;
    });

    const step: Step = { type: 'keypress', selectors: ['#q'] };
    await executeStep(step, 500);
    expect(submitted).toBe(false);
  });

  it('form 외부 요소에서는 keydown/keyup만 발생시키고 오류 없이 종료한다', async () => {
    document.body.innerHTML = '<input id="alone" />';
    const step: Step = { type: 'keypress', selectors: ['#alone'] };
    await expect(executeStep(step, 500)).resolves.toEqual({});
  });
});

describe('executeStep — 오류 처리', () => {
  it('navigation step은 content에서 실행할 수 없다', async () => {
    const step: Step = { type: 'navigation', selectors: [], url: 'https://example.com' };
    await expect(executeStep(step, 500)).rejects.toThrow('background');
  });

  it('element 미발견 시 ElementNotFoundError를 던진다 (N1)', async () => {
    const step: Step = { type: 'click', selectors: ['#missing'] };
    await expect(executeStep(step, 120)).rejects.toBeInstanceOf(ElementNotFoundError);
  });
});

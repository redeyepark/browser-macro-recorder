// @TEST:MACRO-001 U3 — multi-fallback selector 생성기 단위 테스트
import { describe, it, expect, beforeEach } from 'vitest';
import {
  generateSelectors,
  buildCssPath,
  normalizeText,
  TEXT_SELECTOR_PREFIX,
} from '../utils/selector';

beforeEach(() => {
  document.body.innerHTML = '';
});

function mount(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body;
}

describe('generateSelectors 우선순위 (U3: id → data-* → text → CSS path)', () => {
  it('id가 있으면 id selector를 첫 번째로 생성한다', () => {
    mount('<button id="submit-btn">전송</button>');
    const el = document.getElementById('submit-btn')!;
    const selectors = generateSelectors(el);
    expect(selectors[0]).toBe('#submit-btn');
  });

  it('data-* 속성 selector를 id 다음 순위로 생성한다', () => {
    mount('<button id="b1" data-testid="login">로그인</button>');
    const el = document.getElementById('b1')!;
    const selectors = generateSelectors(el);
    expect(selectors[0]).toBe('#b1');
    expect(selectors[1]).toBe('button[data-testid="login"]');
  });

  it('text content selector를 data-* 다음 순위로 생성한다', () => {
    mount('<button data-role="cta">지금 시작하기</button>');
    const el = document.querySelector('button')!;
    const selectors = generateSelectors(el);
    expect(selectors).toContain(`${TEXT_SELECTOR_PREFIX}button|지금 시작하기`);
    expect(selectors.indexOf('button[data-role="cta"]')).toBeLessThan(
      selectors.indexOf(`${TEXT_SELECTOR_PREFIX}button|지금 시작하기`),
    );
  });

  it('CSS path를 항상 마지막 fallback으로 포함한다', () => {
    mount('<div><button>확인</button></div>');
    const el = document.querySelector('button')!;
    const selectors = generateSelectors(el);
    const last = selectors[selectors.length - 1]!;
    expect(last).toContain('button');
    expect(document.querySelector(last)).toBe(el);
  });

  it('id·data·text가 없는 요소도 최소 1개(CSS path)의 selector를 생성한다', () => {
    mount('<div><span></span></div>');
    const el = document.querySelector('span')!;
    const selectors = generateSelectors(el);
    expect(selectors.length).toBeGreaterThanOrEqual(1);
    expect(document.querySelector(selectors[selectors.length - 1]!)).toBe(el);
  });
});

describe('generateSelectors 안정 속성 (name/aria-label/placeholder)', () => {
  it('name 속성 selector를 data-* 다음, text 이전 순위로 생성한다', () => {
    mount('<form><input name="query" data-role="search" /></form>');
    const el = document.querySelector('input')!;
    const selectors = generateSelectors(el);
    expect(selectors).toContain('input[name="query"]');
    expect(selectors.indexOf('input[data-role="search"]')).toBeLessThan(
      selectors.indexOf('input[name="query"]'),
    );
  });

  it('aria-label과 placeholder 속성 selector를 생성한다', () => {
    mount('<input aria-label="검색어 입력" placeholder="검색어를 입력해 주세요" />');
    const el = document.querySelector('input')!;
    const selectors = generateSelectors(el);
    expect(selectors).toContain('input[aria-label="검색어 입력"]');
    expect(selectors).toContain('input[placeholder="검색어를 입력해 주세요"]');
    expect(document.querySelector(selectors[0]!)).toBe(el);
  });

  it('값이 없는 안정 속성은 selector로 만들지 않는다', () => {
    mount('<input name="" />');
    const el = document.querySelector('input')!;
    const selectors = generateSelectors(el);
    expect(selectors.some((s) => s.includes('[name'))).toBe(false);
  });
});

describe('generateSelectors 제외 규칙', () => {
  it('input 요소에는 text selector를 생성하지 않는다', () => {
    mount('<input value="abc" />');
    const el = document.querySelector('input')!;
    const selectors = generateSelectors(el);
    expect(selectors.some((s) => s.startsWith(TEXT_SELECTOR_PREFIX))).toBe(false);
  });

  it('긴 텍스트(60자 초과)에는 text selector를 생성하지 않는다', () => {
    mount(`<p>${'가'.repeat(61)}</p>`);
    const el = document.querySelector('p')!;
    const selectors = generateSelectors(el);
    expect(selectors.some((s) => s.startsWith(TEXT_SELECTOR_PREFIX))).toBe(false);
  });

  it('값이 없는 data 속성은 selector로 만들지 않는다', () => {
    mount('<button data-empty="">확인</button>');
    const el = document.querySelector('button')!;
    const selectors = generateSelectors(el);
    expect(selectors.some((s) => s.includes('data-empty'))).toBe(false);
  });
});

describe('특수 문자 처리', () => {
  it('id의 특수 문자를 이스케이프한다', () => {
    mount('<div id="a:b.c"></div>');
    const el = document.querySelector('div[id]')!;
    const selectors = generateSelectors(el);
    expect(document.querySelector(selectors[0]!)).toBe(el);
  });

  it('data 속성 값의 큰따옴표를 이스케이프한다', () => {
    const div = document.createElement('div');
    div.setAttribute('data-label', 'say "hi"');
    document.body.append(div);
    const selectors = generateSelectors(div);
    expect(selectors.some((s) => s.includes('data-label'))).toBe(true);
  });
});

describe('buildCssPath', () => {
  it('같은 태그 형제가 있으면 nth-of-type을 붙인다', () => {
    mount('<ul><li>1</li><li>2</li><li>3</li></ul>');
    const second = document.querySelectorAll('li')[1]!;
    const path = buildCssPath(second);
    expect(path).toContain('li:nth-of-type(2)');
    expect(document.querySelector(path)).toBe(second);
  });

  it('유일한 태그에는 nth-of-type을 붙이지 않는다', () => {
    mount('<div><button>확인</button></div>');
    const el = document.querySelector('button')!;
    expect(buildCssPath(el)).not.toContain('nth-of-type');
  });
});

describe('normalizeText', () => {
  it('연속 공백과 앞뒤 공백을 정규화한다', () => {
    expect(normalizeText('  안녕   하세요\n ')).toBe('안녕 하세요');
    expect(normalizeText(null)).toBe('');
    expect(normalizeText(undefined)).toBe('');
  });
});

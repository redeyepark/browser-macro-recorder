// @TEST:MACRO-001 U3, S1, N1 — selector 해석·element-wait 단위 테스트
import { describe, it, expect, beforeEach } from 'vitest';
import {
  resolveSelector,
  resolveFirst,
  isVisible,
  waitForElement,
  ElementNotFoundError,
} from '../utils/resolver';

beforeEach(() => {
  document.body.innerHTML = '';
});

function mount(html: string): void {
  document.body.innerHTML = html;
}

describe('resolveSelector', () => {
  it('CSS selector로 element를 찾는다', () => {
    mount('<button id="ok">확인</button>');
    expect(resolveSelector('#ok')).toBe(document.getElementById('ok'));
  });

  it('text= selector로 텍스트가 일치하는 element를 찾는다', () => {
    mount('<button>  지금   시작하기 </button>');
    const el = resolveSelector('text=button|지금 시작하기');
    expect(el).toBe(document.querySelector('button'));
  });

  it('text= selector에서 일치하는 텍스트가 없으면 null을 반환한다', () => {
    mount('<button>다른 텍스트</button>');
    expect(resolveSelector('text=button|지금 시작하기')).toBeNull();
  });

  it('구분자 없는 text= selector는 null을 반환한다', () => {
    mount('<button>확인</button>');
    expect(resolveSelector('text=button확인')).toBeNull();
  });

  it('잘못된 CSS selector는 예외 없이 null을 반환한다', () => {
    mount('<button>확인</button>');
    expect(resolveSelector(':::invalid:::')).toBeNull();
  });

  it('매칭되지 않는 CSS selector는 null을 반환한다', () => {
    mount('<button>확인</button>');
    expect(resolveSelector('#missing')).toBeNull();
  });
});

describe('resolveFirst (U3: 배열 순서대로 최초 매칭)', () => {
  it('앞선 selector가 실패하면 다음 fallback으로 넘어간다', () => {
    mount('<button data-role="cta">확인</button>');
    const el = resolveFirst(['#missing', ':::bad:::', 'button[data-role="cta"]']);
    expect(el).toBe(document.querySelector('button'));
  });

  it('모든 selector가 실패하면 null을 반환한다', () => {
    mount('<div></div>');
    expect(resolveFirst(['#a', '#b'])).toBeNull();
  });
});

describe('isVisible (S1: visible 판정)', () => {
  it('일반 element는 visible로 판정한다', () => {
    mount('<button>확인</button>');
    expect(isVisible(document.querySelector('button')!)).toBe(true);
  });

  it('display:none element는 invisible로 판정한다', () => {
    mount('<button style="display:none">확인</button>');
    expect(isVisible(document.querySelector('button')!)).toBe(false);
  });

  it('visibility:hidden element는 invisible로 판정한다', () => {
    mount('<button style="visibility:hidden">확인</button>');
    expect(isVisible(document.querySelector('button')!)).toBe(false);
  });

  it('hidden 속성 element는 invisible로 판정한다', () => {
    mount('<button hidden>확인</button>');
    expect(isVisible(document.querySelector('button')!)).toBe(false);
  });

  it('조상이 display:none이면 invisible로 판정한다', () => {
    mount('<div style="display:none"><button>확인</button></div>');
    expect(isVisible(document.querySelector('button')!)).toBe(false);
  });

  it('DOM에 연결되지 않은 element는 invisible로 판정한다', () => {
    const el = document.createElement('button');
    expect(isVisible(el)).toBe(false);
  });
});

describe('waitForElement (S1: element-wait, N1: timeout 실패)', () => {
  it('이미 존재하고 visible이면 즉시 resolve한다', async () => {
    mount('<button id="now">확인</button>');
    const el = await waitForElement(['#now'], 500);
    expect(el).toBe(document.getElementById('now'));
  });

  it('나중에 추가된 element를 기다렸다가 resolve한다', async () => {
    setTimeout(() => {
      const btn = document.createElement('button');
      btn.id = 'later';
      document.body.appendChild(btn);
    }, 30);
    const el = await waitForElement(['#later'], 3000);
    expect(el.id).toBe('later');
  });

  it('invisible → visible 전환을 감지하여 resolve한다', async () => {
    mount('<button id="reveal" style="display:none">확인</button>');
    const btn = document.getElementById('reveal')!;
    setTimeout(() => btn.removeAttribute('style'), 30);
    const el = await waitForElement(['#reveal'], 3000);
    expect(el).toBe(btn);
  });

  it('timeout 내 미발견 시 ElementNotFoundError로 reject한다 (N1)', async () => {
    await expect(waitForElement(['#never'], 120)).rejects.toBeInstanceOf(
      ElementNotFoundError,
    );
  });
});

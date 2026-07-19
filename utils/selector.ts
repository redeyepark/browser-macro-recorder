// @SPEC:MACRO-001 U3 — multi-fallback selector 배열 생성 (순수 함수)
// 우선순위: id → data-* 속성 → 안정 속성(name/aria-label/placeholder) → text content → CSS path

/** text content 매칭 selector 접두사. 형식: "text=태그|정규화된 텍스트" */
export const TEXT_SELECTOR_PREFIX = 'text=';

/** text selector로 기록할 최대 텍스트 길이 */
const MAX_TEXT_LENGTH = 60;

/** text content 매칭이 무의미한 폼 요소 */
const NON_TEXT_TAGS = new Set(['input', 'textarea', 'select', 'option', 'html', 'body']);

function cssEscape(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  // CSS.escape 미지원 환경 fallback: 영숫자·하이픈·언더스코어 외 문자 이스케이프
  return value.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
}

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/** 공백을 정규화한 직접 텍스트 (자식 요소 텍스트 포함 여부는 textContent 기준) */
export function normalizeText(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

function buildIdSelector(el: Element): string | null {
  return el.id ? `#${cssEscape(el.id)}` : null;
}

function buildDataAttrSelectors(el: Element): string[] {
  const tag = el.tagName.toLowerCase();
  const selectors: string[] = [];
  for (const attr of Array.from(el.attributes)) {
    if (attr.name.startsWith('data-') && attr.value) {
      selectors.push(`${tag}[${attr.name}="${escapeAttrValue(attr.value)}"]`);
    }
  }
  return selectors;
}

/** 페이지 구조가 바뀌어도 유지되는 경향이 있는 속성 (검색창의 name="query" 등) */
const STABLE_ATTRS = ['name', 'aria-label', 'placeholder'] as const;

function buildStableAttrSelectors(el: Element): string[] {
  const tag = el.tagName.toLowerCase();
  const selectors: string[] = [];
  for (const attrName of STABLE_ATTRS) {
    const value = el.getAttribute(attrName);
    if (value) {
      selectors.push(`${tag}[${attrName}="${escapeAttrValue(value)}"]`);
    }
  }
  return selectors;
}

function buildTextSelector(el: Element): string | null {
  const tag = el.tagName.toLowerCase();
  if (NON_TEXT_TAGS.has(tag)) return null;
  const text = normalizeText(el.textContent);
  if (!text || text.length > MAX_TEXT_LENGTH) return null;
  return `${TEXT_SELECTOR_PREFIX}${tag}|${text}`;
}

/** 최후 fallback: 문서 루트부터의 nth-of-type CSS 경로 */
export function buildCssPath(el: Element): string {
  const parts: string[] = [];
  let current: Element | null = el;
  while (current && current.tagName.toLowerCase() !== 'html') {
    const tag = current.tagName.toLowerCase();
    const parent: Element | null = current.parentElement;
    if (!parent) {
      parts.unshift(tag);
      break;
    }
    const sameTagSiblings = Array.from(parent.children).filter(
      (child) => child.tagName === current!.tagName,
    );
    const index = sameTagSiblings.indexOf(current) + 1;
    parts.unshift(sameTagSiblings.length > 1 ? `${tag}:nth-of-type(${index})` : tag);
    current = parent;
  }
  return parts.join(' > ');
}

/**
 * element에 대한 multi-fallback selector 배열을 생성한다 (U3).
 * 재생 시 배열 순서대로 시도하며, 최초 매칭 selector를 사용한다.
 */
export function generateSelectors(el: Element): string[] {
  const selectors: string[] = [];

  const idSelector = buildIdSelector(el);
  if (idSelector) selectors.push(idSelector);

  selectors.push(...buildDataAttrSelectors(el));

  selectors.push(...buildStableAttrSelectors(el));

  const textSelector = buildTextSelector(el);
  if (textSelector) selectors.push(textSelector);

  selectors.push(buildCssPath(el));

  return selectors;
}

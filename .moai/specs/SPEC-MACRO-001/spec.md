---
id: SPEC-MACRO-001
version: 0.1.1
status: completed
created: 2026-07-18
updated: 2026-07-19
author: redeyepark
priority: high
---

# SPEC-MACRO-001: 브라우저 매크로 녹화/재생 Chrome 확장 (MV3)

@SPEC:MACRO-001

## HISTORY

| 버전  | 날짜       | 변경 내용                                                        | 작성자     |
| ----- | ---------- | ---------------------------------------------------------------- | ---------- |
| 0.1.0 | 2026-07-18 | 최초 작성. 사용자 승인: 단일 SPEC, WXT+TypeScript, step 삭제 기능 MVP 포함 | redeyepark |
| 0.1.1 | 2026-07-19 | 구현 완료 반영. U3 selector 우선순위에 안정 속성(name/aria-label/placeholder) 추가, keypress(Enter) 재생에 폼 제출 fallback 명세 추가 (포털 사이트 재생 실패 대응) | redeyepark |

## Environment (환경)

- **플랫폼**: Chrome 확장 프로그램, Manifest V3 전용
- **대상 브라우저**: Chrome 최신 안정 버전 (Chromium 계열 호환은 부수 효과로 간주, 별도 검증하지 않음)
- **실행 컨텍스트**: background service worker + content script + popup UI 3-레이어
- **데이터 저장소**: `chrome.storage.local` (매크로 영속 저장), `chrome.storage.session` (녹화/재생 세션 상태)
- **사용 형태**: 개인용 단일 사용자 도구. 서버·계정·동기화 없음

## Assumptions (가정)

- 사용자는 확장을 개발자 모드 또는 로컬 빌드로 설치하여 개인 용도로 사용한다
- 녹화와 재생은 동일한(또는 동일 구조의) 웹페이지에서 수행된다
- 녹화 대상 액션은 단일 탭 내에서 발생한다 (새 탭·새 창 이동은 범위 외)
- 대상 페이지는 일반적인 DOM 기반 웹페이지이다 (cross-origin iframe 내부 요소는 범위 외)
- Synthetic 이벤트(`isTrusted: false`)를 차단하는 일부 사이트에서는 재생이 동작하지 않을 수 있음을 사용자가 수용한다 (plan.md 리스크 R2 참조). 단, Enter에 의한 폼 제출은 `requestSubmit()` fallback으로 보완한다

## Requirements (요구사항)

### REQ-U: Ubiquitous Requirements (보편 요구사항)

- **U1**: 시스템은 항상 매크로를 named JSON 객체로 `chrome.storage.local`에 저장해야 한다.
  - 매크로 스키마: `{ id, name, createdAt, steps[] }`
  - step 스키마: `{ type, selectors[], value?, url? }` (type: `click` | `input` | `keypress` | `navigation`)
- **U2**: 시스템은 항상 Manifest V3 규격을 준수해야 한다 (background는 service worker, remote code 실행 금지).
- **U3**: 시스템은 항상 각 element 대상 step에 multi-fallback selector 배열을 기록해야 한다.
  - 우선순위: `id` → `data-*` 속성 → 안정 속성(`name` / `aria-label` / `placeholder`) → text content 매칭 → CSS path
  - 재생 시 배열 순서대로 시도하고, 최초로 매칭에 성공한 selector를 사용한다

### REQ-E: Event-driven Requirements (이벤트 기반 요구사항)

- **E1**: WHEN 사용자가 popup에서 녹화 시작을 실행하면 THEN content script는 현재 활성 탭에서 click, text input, Enter key, page navigation 이벤트 캡처를 시작한다.
- **E2**: WHEN 녹화 중 page navigation이 발생하면 THEN service worker는 녹화 세션을 유지한 채 navigation step을 기록하고, 새 페이지에서 이벤트 캡처를 재개한다.
- **E3**: WHEN 사용자가 녹화 중지를 실행하면 THEN 시스템은 매크로 이름을 입력받아 저장한다 (이름 미입력 시 저장하지 않고 폐기 여부를 확인한다).
- **E4**: WHEN 사용자가 저장된 매크로의 재생을 실행하면 THEN 시스템은 현재 활성 탭에서 step을 기록된 순서대로 실행한다.
- **E5**: WHEN 사용자가 매크로 상세 화면에서 개별 step을 삭제하면 THEN 시스템은 해당 step을 매크로에서 제거하고 변경된 매크로를 `chrome.storage.local`에 즉시 영속화한다.
- **E6**: WHEN 사용자가 매크로 삭제를 실행하면 THEN 시스템은 확인 후 해당 매크로를 `chrome.storage.local`에서 제거한다.

### REQ-S: State-driven Requirements (상태 기반 요구사항)

- **S1**: WHILE 재생 중, 시스템은 각 step 실행 전에 대상 element가 DOM에 존재하고 visible 상태가 될 때까지 대기한다.
  - 고정 delay 방식 금지. polling 또는 MutationObserver 기반 대기
  - step당 대기 timeout: 10초
- **S2**: WHILE 녹화 또는 재생 중, 시스템은 popup과 확장 아이콘 badge에 현재 상태(REC / PLAY)를 표시한다.
- **S3**: WHILE 녹화 중, content script는 캡처한 이벤트를 즉시 service worker로 전송하고, service worker는 세션 상태를 `chrome.storage.session`에 보존한다 (service worker idle 종료 대비).

### REQ-N: Unwanted Behavior Requirements (금지 동작 요구사항)

- **N1**: IF 재생 중 대상 element를 timeout(10초) 내에 찾지 못하면 THEN 시스템은 재생을 즉시 중단하고 실패한 step 번호와 사유를 사용자에게 표시해야 한다. 시스템은 무한 대기하거나 조용히 실패하지 않아야 한다.
- **N2**: 시스템은 매크로 데이터 및 사용자 브라우징 정보를 외부 서버로 전송하지 않아야 한다 (외부 network 요청 0건).
- **N3**: 시스템은 녹화 중이 아닐 때 페이지 이벤트를 수집하지 않아야 한다 (녹화 종료 시 모든 이벤트 리스너 해제).
- **N4**: 시스템은 password 타입 입력 필드(`input[type="password"]`)의 값을 기록하지 않아야 한다 (해당 step은 값 없이 기록하고 재생 시 사용자 직접 입력 안내).

### REQ-O: Optional Requirements (선택 요구사항)

- **O1**: 가능하면 매크로 저장 포맷을 Chrome DevTools Recorder user-flow JSON과 호환 가능한 구조로 설계한다 (내부 스키마를 유사 구조로 유지하여 향후 export 변환 여지 확보).

## Non-goals (범위 제외)

다음 기능은 본 SPEC의 범위에서 명시적으로 제외한다:

- OCR / 이미지 인식 기반 요소 탐지
- 매크로 스케줄링 (예약 실행)
- 멀티탭 / 멀티윈도우 녹화·재생
- 조건문 / 루프 등 흐름 제어
- 코드 export (Puppeteer/Playwright 스크립트 생성)
- 클라우드 동기화 / 계정 기능
- step 순서 변경 및 step 값 편집 (step 삭제만 지원 — E5)
- cross-origin iframe 내부 요소 조작

## Specifications (명세 요약)

- **저장 단위**: 매크로 1건 = JSON 객체 1건, `chrome.storage.local` key는 매크로 `id`
- **selector 생성기**: 순수 함수로 구현하여 단위 테스트 대상으로 한다 (acceptance.md DoD 참조)
- **재생 실행기**: click은 이벤트 dispatch, input은 value 설정 후 `input`/`change` 이벤트 dispatch, keypress(Enter)는 `keydown`/`keyup` dispatch 후 폼 제출 fallback
  - synthetic 키 이벤트(`isTrusted: false`)는 브라우저 기본 동작(폼 제출)을 일으키지 않으므로, 페이지가 keydown을 `preventDefault`로 소비하지 않았고 대상이 `<form>` 내부이면 `requestSubmit()`으로 제출을 재현한다
- **permissions**: `storage`, `tabs`, `scripting`, `activeTab` + `host_permissions: <all_urls>` (navigation 후 녹화 재개용 최소 구성)

## Traceability (추적성)

- 요구사항 태그: @SPEC:MACRO-001 (하위 항목: U1–U3, E1–E6, S1–S3, N1–N4, O1)
- 구현 계획: [plan.md](./plan.md)
- 인수 기준: [acceptance.md](./acceptance.md)
- 구현 단계: `/moai run SPEC-MACRO-001` 에서 본 태그를 코드 주석(@DOC:MACRO-001, @TEST:MACRO-001)으로 연결

# 브라우저 매크로 레코더 (Browser Macro Recorder)

브라우저에서 수행한 액션(클릭, 텍스트 입력, Enter 키, 페이지 이동)을 녹화하고, 이름을 붙여 저장한 뒤 언제든 다시 재생할 수 있는 Chrome 확장 프로그램입니다. Manifest V3 기반으로 동작하며, 모든 데이터는 브라우저 로컬 저장소에만 보관됩니다.

## 주요 기능

- **매크로 녹화**: 활성 탭에서 클릭, 텍스트 입력, Enter 키, 페이지 이동 이벤트를 순서대로 기록합니다.
- **Multi-fallback selector**: 각 요소에 대해 `id` → `data-*` 속성 → 안정 속성(`name`/`aria-label`/`placeholder`) → 텍스트 매칭 → CSS path 순의 selector 배열을 기록하여, id가 없거나 난독화된 페이지에서도 재생 성공률을 높입니다.
- **Enter 폼 제출 fallback**: 스크립트로 dispatch한 Enter 키는 브라우저 기본 동작(폼 제출)을 일으키지 않으므로, 페이지가 keydown을 소비하지 않으면 가장 가까운 `<form>`을 `requestSubmit()`으로 제출합니다. 구글·네이버 검색처럼 폼 제출 기반 페이지의 재생을 지원합니다.
- **요소 대기 기반 재생**: 고정 지연 없이 대상 요소가 DOM에 나타나고 visible 상태가 될 때까지 대기(step당 최대 10초)한 후 실행합니다. timeout 시 실패한 step 번호와 사유를 표시하고 즉시 중단합니다.
- **페이지 이동을 넘나드는 녹화**: 녹화 중 페이지가 이동해도 세션을 유지한 채 navigation step을 기록하고 새 페이지에서 캡처를 재개합니다.
- **step / 매크로 삭제**: 매크로 상세 화면에서 개별 step을 삭제하거나 매크로 전체를 삭제할 수 있습니다.
- **비밀번호 보호**: `input[type="password"]` 필드의 값은 기록하지 않으며, 재생 시 사용자가 직접 입력하도록 안내합니다.
- **상태 badge 표시**: 녹화 중(REC) / 재생 중(PLAY) 상태를 확장 아이콘 badge와 popup에 표시합니다.
- **완전 로컬 동작**: 외부 서버로의 network 요청이 0건입니다. 매크로 데이터는 `chrome.storage.local`에만 저장됩니다.

## 설치 방법

```bash
npm install
npm run build
```

빌드 결과물은 `.output/chrome-mv3` 디렉터리에 생성됩니다.

1. Chrome에서 `chrome://extensions` 페이지를 엽니다.
2. 우측 상단의 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다** 버튼을 클릭합니다.
4. `.output/chrome-mv3` 디렉터리를 선택합니다.

## 사용 방법

1. 매크로를 녹화할 페이지에서 확장 아이콘을 클릭해 popup을 엽니다.
2. **녹화 시작**을 누르면 현재 탭에서 이벤트 캡처가 시작됩니다 (badge에 REC 표시).
3. 페이지에서 원하는 작업(클릭, 입력, Enter, 페이지 이동)을 수행합니다.
4. popup에서 **녹화 중지**를 누르고 매크로 이름을 입력해 저장합니다.
5. 저장된 매크로 목록에서 **재생**을 누르면 현재 활성 탭에서 기록된 순서대로 step이 실행됩니다 (badge에 PLAY 표시).
6. 매크로 상세 화면에서 개별 step 삭제 또는 매크로 전체 삭제가 가능합니다.

## 개발 가이드

| 명령어 | 설명 |
| --- | --- |
| `npm run dev` | WXT 개발 모드 실행 (HMR 지원) |
| `npm run build` | 프로덕션 빌드 (`.output/chrome-mv3`) |
| `npm run compile` | TypeScript 타입 검사 (`tsc --noEmit`) |
| `npm run test` | Vitest 단위 테스트 실행 |
| `npm run coverage` | 테스트 커버리지 측정 |
| `npm run zip` | 배포용 zip 패키징 |

기술 스택: [WXT](https://wxt.dev) 0.20 + TypeScript 5.9 + Vitest (happy-dom)

## 프로젝트 구조

```
BPlug_in/
├── entrypoints/
│   ├── background.ts      # service worker: 세션 상태 관리, badge, 메시지 라우팅
│   ├── content.ts         # content script: 이벤트 캡처(녹화), step 실행(재생)
│   └── popup/             # popup UI: 녹화/재생 제어, 매크로 목록·상세
│       ├── index.html
│       ├── main.ts
│       └── style.css
├── utils/
│   ├── types.ts           # 매크로/step 스키마 및 메시지 타입 정의
│   ├── selector.ts        # multi-fallback selector 생성기 (순수 함수)
│   ├── resolver.ts        # selector 배열 순차 매칭 및 요소 대기
│   ├── executor.ts        # step 실행기 (click/input/keypress dispatch)
│   ├── recorder.ts        # 이벤트 → step 변환 로직
│   └── storage.ts         # chrome.storage 래퍼 (local/session)
├── tests/                 # Vitest 단위 테스트 (67 cases)
└── .moai/specs/SPEC-MACRO-001/   # SPEC 문서 (요구사항·계획·인수 기준)
```

## 알려진 제한 사항

- **synthetic 이벤트 차단 사이트**: 재생은 스크립트로 이벤트를 dispatch하므로 `isTrusted: false`입니다. 이를 검사해 차단하는 일부 사이트에서는 재생이 동작하지 않을 수 있습니다. Enter에 의한 폼 제출은 `requestSubmit()` fallback으로 보완됩니다.
- **단일 탭 전용**: 새 탭·새 창으로 이동하는 액션은 녹화·재생 범위에 포함되지 않습니다.
- **cross-origin iframe**: iframe 내부 요소는 녹화·재생 대상이 아닙니다.
- **step 편집 미지원**: step 순서 변경 및 값 편집은 지원하지 않습니다 (삭제만 가능).

## SPEC 참조

본 프로젝트는 SPEC-First DDD 워크플로우로 개발되었습니다. 상세 요구사항(EARS 형식), 구현 계획, 인수 기준은 [.moai/specs/SPEC-MACRO-001/](.moai/specs/SPEC-MACRO-001/)에서 확인할 수 있습니다.

- [spec.md](.moai/specs/SPEC-MACRO-001/spec.md) — 요구사항 명세
- [plan.md](.moai/specs/SPEC-MACRO-001/plan.md) — 구현 계획
- [acceptance.md](.moai/specs/SPEC-MACRO-001/acceptance.md) — 인수 기준

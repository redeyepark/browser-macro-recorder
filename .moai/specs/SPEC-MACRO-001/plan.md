# SPEC-MACRO-001 구현 계획 (plan.md)

@SPEC:MACRO-001 | 관련 문서: [spec.md](./spec.md) · [acceptance.md](./acceptance.md)

## 1. 아키텍처 (MV3 3-레이어)

### background (service worker)

- 녹화/재생 세션 상태 관리. 상태는 `chrome.storage.session`에 보존하여 service worker idle 종료(약 30초) 후 재기동 시 복원 (spec S3)
- popup ↔ content script 간 메시지 라우팅 (`chrome.runtime.onMessage`)
- navigation 감지: `chrome.tabs.onUpdated`(status: complete)로 페이지 전환을 인지하고, 녹화 세션이 활성 상태면 새 페이지의 content script에 캡처 재개를 지시 (spec E2)
- 확장 아이콘 badge 상태 표시 (REC / PLAY) (spec S2)

### content script

- **Recorder**: capture-phase 이벤트 리스너(click, input 관련, keydown)로 사용자 액션을 캡처
  - text input은 키 단위가 아니라 blur 또는 Enter 시점에 최종값 1회 기록
  - password 필드는 값 미기록 (spec N4)
  - 캡처 즉시 service worker로 전송, 로컬 버퍼링 금지 (페이지 이동 시 유실 방지)
- **Selector 생성기**: 순수 함수. element → multi-fallback selector 배열 생성 (`id` → `data-*` → text content → CSS path) (spec U3). 단위 테스트 핵심 대상
- **Player**: step 실행기. 실행 전 element-wait(polling/MutationObserver, timeout 10초) → 최초 매칭 selector로 액션 수행 (spec S1, N1)

### popup (vanilla TS + HTML)

- 매크로 목록 표시, 녹화 시작/중지, 재생, 매크로 삭제 (spec E1, E3, E4, E6)
- 매크로 상세 화면: step 목록 표시 + 개별 step 삭제 (spec E5)
- 녹화/재생 상태 표시 (spec S2)

### 데이터 흐름

```
[페이지 이벤트] → content script(Recorder) → service worker → chrome.storage.session(세션)
[녹화 중지] → 이름 입력 → chrome.storage.local(영속)
[재생] → popup → service worker → content script(Player) → step 순차 실행
```

### permissions

`storage`, `tabs`, `scripting`, `activeTab`, `host_permissions: <all_urls>`
(`<all_urls>`는 navigation 이후 녹화 재개를 위해 필요. 외부 network 요청은 0건 — spec N2)

## 2. Task 분해 (우선순위 기반, 시간 추정 없음)

### Primary Goal (핵심 기능)

1. 프로젝트 스캐폴딩: WXT + TypeScript + Vitest 초기화, MV3 manifest 구성
2. 스토리지 모듈: 매크로 JSON 스키마 정의, `chrome.storage.local` CRUD (매크로 저장/조회/삭제/step 삭제 — E5, E6 포함)
3. Selector 생성기: multi-fallback 배열 생성 순수 함수 + 단위 테스트
4. Recorder: 이벤트 캡처 → service worker 전송 → 세션 상태 관리
5. Player: element-wait 로직 + step 실행기 + 실패 시 중단·오류 보고 (N1)
6. Popup UI: 매크로 목록 / 녹화 시작·중지 / 재생 / 매크로 삭제 / 상세 화면의 step 삭제

### Secondary Goal (보강 기능)

7. Navigation 연속 녹화: `tabs.onUpdated` 연동, navigation step 기록·재개 (E2)
8. 오류 표시 UX: 재생 실패 step 번호·사유 표시 (N1), 이름 미입력 시 폐기 확인 (E3)
9. Badge 상태 표시 (REC / PLAY) (S2)
10. Password 필드 값 미기록 처리 (N4)

### Optional Goal (선택 기능)

11. DevTools Recorder user-flow JSON 호환 구조 정렬 (O1)

### 의존 관계

- Task 2, 3 완료 후 Task 4 착수 / Task 4 완료 후 Task 5 착수 / Task 6은 Task 2 완료 후 병행 가능
- Secondary는 Primary 전체 완료 후 착수

## 3. 기술 스택 (2026-07-18 npm 확인, production 안정 버전)

| 항목       | 선택             | 확인 버전                          | 근거                                                                                       |
| ---------- | ---------------- | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| 프레임워크 | WXT              | 0.20.27                            | MV3 특화, manifest 자동 생성, HMR. CRXJS 대비 유지보수 활발. MV3 빌드 잡무 제거 효과가 큼   |
| 언어       | TypeScript       | 7.0.2 (호환 이슈 시 5.9.x fallback) | chrome API 타입 안전성                                                                     |
| UI         | vanilla TS + HTML | -                                  | popup이 목록+버튼 수준이라 React/Vue 불필요                                                |
| 테스트     | Vitest           | 4.1.10                             | selector 생성기·스토리지 스키마 단위 테스트. E2E는 범위 외(acceptance.md 수동 시나리오 대체) |

최종 버전 고정(lockfile)은 `/moai run SPEC-MACRO-001` 단계에서 재확인한다.

## 4. 리스크 및 대응

| ID  | 리스크                                                       | 영향                          | 대응                                                                                                          |
| --- | ------------------------------------------------------------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| R1  | Selector 불안정 (동적 class, id 부재)                        | 재생 실패                     | multi-fallback selector 배열 + text content 매칭 (U3). 실패 시 step 번호·사유 명시 보고 (N1)                   |
| R2  | Synthetic 이벤트 `isTrusted: false` — 일부 사이트가 무시     | 특정 사이트에서 재생 미동작   | MVP는 dispatch 방식 유지, 알려진 제약으로 문서화. Enter의 폼 제출은 `requestSubmit()` fallback으로 보완 (v0.1.1). `chrome.debugger` 방식은 defer (권한 경고 UX 부적합) |
| R3  | MV3 service worker idle 종료 (약 30초)                       | 녹화 세션 유실                | 세션 상태를 `chrome.storage.session`에 저장, service worker 재기동 시 복원 (S3)                                |
| R4  | SPA navigation (history API, unload 없음)                    | navigation step 누락/중복     | `tabs.onUpdated` + content script 생존 여부로 판별, URL 변경만 기록                                            |
| R5  | 녹화 중 페이지 이동 시 content script 소멸                   | 캡처 이벤트 유실              | 이벤트를 캡처 즉시 service worker로 전송, content script 로컬 버퍼링 금지                                      |
| R6  | step 삭제 후 매크로 논리 깨짐 (예: navigation step만 삭제)   | 재생 결과가 기대와 달라짐     | 삭제는 사용자 책임 범위로 명시(개인용 도구). 삭제 직후 storage 즉시 영속화로 데이터 정합성만 보장 (E5)         |

## 5. 품질 게이트 연계

- TRUST 5 준수, coverage 목표 85% (selector 생성기·스토리지 모듈 중심)
- LSP 품질 게이트: run 단계 error 0 / type error 0 / lint error 0
- Definition of Done은 [acceptance.md](./acceptance.md) 참조

## 6. 다음 단계

- `/moai run SPEC-MACRO-001` — manager-ddd가 ANALYZE-PRESERVE-IMPROVE 사이클로 구현 (신규 프로젝트이므로 ANALYZE는 스캐폴딩 구조 검증, PRESERVE는 스키마·selector 생성기 테스트 우선 작성으로 적용)
- 구현 완료 후 `/moai sync SPEC-MACRO-001` — 문서화 및 PR

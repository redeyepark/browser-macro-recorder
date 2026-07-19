# Changelog

이 프로젝트의 주요 변경 사항을 기록합니다.

형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따르며,
버전 관리는 [Semantic Versioning](https://semver.org/lang/ko/)을 준수합니다.

## [0.1.1] - 2026-07-19

포털 사이트(구글·네이버 홈 등)에서 재생이 실패하는 문제 개선.

### Added

- 안정 속성 selector: `name`/`aria-label`/`placeholder` 속성 selector를 `data-*` 다음 순위로 생성 (U3). id가 없거나 난독화된 검색창(`name="query"` 등)의 재매칭 성공률 개선
- Enter 폼 제출 fallback: 재생 시 keydown이 `preventDefault`로 소비되지 않고 대상이 `<form>` 내부이면 `requestSubmit()`으로 브라우저 기본 동작(폼 제출)을 재현 (E4). synthetic 키 이벤트가 기본 동작을 일으키지 않는 제약 대응

### Quality

- 단위 테스트 61건 → 67건 (신규 6건: 폼 제출 fallback 3건, 안정 속성 selector 3건)
- TypeScript 타입 오류 0건, WXT 프로덕션 빌드 검증 완료 (22.3 kB)

## [0.1.0] - 2026-07-19

SPEC-MACRO-001 최초 릴리스. Chrome Manifest V3 기반 브라우저 매크로 녹화/재생 확장.

### Added

- 매크로 녹화: 활성 탭에서 클릭, 텍스트 입력, Enter 키, 페이지 이동 이벤트 캡처 (E1)
- 녹화 중 페이지 이동 시 세션을 유지하며 navigation step 기록 및 캡처 재개 (E2)
- 매크로 이름 입력 후 `chrome.storage.local`에 named JSON 객체로 저장 (E3, U1)
- 저장된 매크로 재생: 기록된 순서대로 step 실행 (E4)
- Multi-fallback selector 생성기: `id` → `data-*` → 텍스트 매칭 → CSS path 우선순위 배열 (U3)
- 요소 대기 기반 재생: 고정 지연 없이 대상 요소의 존재·visible 상태를 polling으로 대기, step당 timeout 10초 (S1)
- 재생 실패 처리: timeout 시 즉시 중단하고 실패 step 번호와 사유 표시 (N1)
- 매크로 상세 화면에서 개별 step 삭제 및 즉시 영속화 (E5)
- 매크로 삭제 (확인 후 제거) (E6)
- 녹화(REC) / 재생(PLAY) 상태를 확장 아이콘 badge와 popup에 표시 (S2)
- service worker idle 종료 대비 `chrome.storage.session` 기반 세션 상태 보존 (S3)

### Security

- `input[type="password"]` 필드 값 미기록, 재생 시 직접 입력 안내 (N4)
- 외부 network 요청 0건: 매크로 데이터와 브라우징 정보는 로컬에만 저장 (N2)
- 녹화 종료 시 모든 페이지 이벤트 리스너 해제, 비녹화 시 이벤트 미수집 (N3)
- Manifest V3 준수: background service worker, remote code 실행 없음 (U2)

### Quality

- 단위 테스트 61건 통과 (Vitest + happy-dom)
- 커버리지: statements 94.32% / branch 86.76% / functions 100% / lines 97.56%
- TypeScript 타입 오류 0건, WXT 프로덕션 빌드 검증 완료 (21.98 kB)

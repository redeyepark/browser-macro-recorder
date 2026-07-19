# SPEC-MACRO-001 인수 기준 (acceptance.md)

@SPEC:MACRO-001 | 관련 문서: [spec.md](./spec.md) · [plan.md](./plan.md)

## 1. 인수 시나리오 (Given-When-Then)

### 시나리오 1 — 녹화·저장·재생 happy path (E1, E3, E4, U1)

- **Given** 사용자가 확장을 설치하고 임의의 웹페이지를 열었을 때
- **When** popup에서 녹화 시작 → 페이지에서 버튼 클릭, 텍스트 입력, Enter 수행 → 녹화 중지 후 "테스트매크로"라는 이름으로 저장 → 페이지를 초기 상태로 리셋 → 해당 매크로 재생을 클릭하면
- **Then** 기록된 step이 원래 순서대로 실행되고, 각 element가 나타난 후에만 액션이 수행되며, 재생 완료 상태가 popup에 표시된다. 저장된 매크로는 `chrome.storage.local`에 `{id, name, createdAt, steps[]}` 스키마로 존재한다

### 시나리오 2 — 재생 중 element 미발견 (N1, edge)

- **Given** 저장된 매크로의 대상 element가 현재 페이지에 존재하지 않을 때
- **When** 사용자가 재생을 클릭하면
- **Then** 시스템은 10초 대기 후 재생을 중단하고 "step N 실패: element not found" 형태의 오류(실패 step 번호 + 사유)를 표시하며, 이후 step을 실행하지 않는다

### 시나리오 3 — navigation을 걸친 녹화 (E2, edge)

- **Given** 녹화 중 링크 클릭으로 새 페이지가 로드되었을 때
- **When** 새 페이지에서 사용자가 추가 클릭을 수행하면
- **Then** 이전 페이지의 step + navigation step + 새 페이지의 step이 하나의 매크로에 순서대로 기록되며, 녹화 상태(REC)가 페이지 전환 후에도 유지된다

### 시나리오 4 — 페이지 로딩 전 재생 (S1, edge)

- **Given** 재생 시작 시점에 페이지가 아직 로딩 중일 때
- **When** 첫 step의 대상 element가 아직 DOM에 없으면
- **Then** 시스템은 즉시 실패하지 않고 element 출현·visible 상태까지 대기(최대 10초)한 후 step을 실행한다. 고정 delay가 아닌 element-wait 방식으로 동작한다

### 시나리오 5 — 개별 step 삭제 (E5)

- **Given** 3개 이상의 step을 가진 매크로가 저장되어 있고, 사용자가 popup의 매크로 상세 화면을 열었을 때
- **When** 사용자가 두 번째 step의 삭제를 실행하면
- **Then** 해당 step이 목록에서 즉시 제거되고, 변경된 매크로가 `chrome.storage.local`에 영속화되며(popup 재실행 후에도 삭제 상태 유지), 이후 재생 시 남은 step만 원래 순서대로 실행된다

## 2. 추가 edge case 검증 항목

| 항목 | 기대 동작 | 관련 요구사항 |
| --- | --- | --- |
| 녹화 중지 시 이름 미입력 | 저장하지 않고 폐기 여부 확인 | E3 |
| 녹화 종료 후 페이지 조작 | 어떤 이벤트도 수집되지 않음 (리스너 해제) | N3 |
| password 필드 입력 녹화 | 값 없이 step 기록, 재생 시 직접 입력 안내 | N4 |
| service worker idle 종료 후 녹화 계속 | 세션 상태가 `chrome.storage.session`에서 복원되어 녹화 유지 | S3 |
| 매크로 삭제 | 확인 후 `chrome.storage.local`에서 제거 | E6 |
| multi-fallback selector | 첫 selector 실패 시 다음 순위로 자동 시도 | U3 |
| 안정 속성 selector | `name`/`aria-label`/`placeholder` 속성으로 매칭 (`data-*` 다음 순위) — id가 없거나 난독화된 포털 페이지 대응 | U3 |
| Enter 재생 시 폼 제출 | keydown이 `preventDefault`로 소비되지 않고 대상이 form 내부이면 `requestSubmit()`으로 제출 재현. 페이지가 keydown을 소비하면 이중 제출 방지를 위해 미제출 | E4 |

## 3. Definition of Done

- [ ] 시나리오 1~5 전체 통과 (수동 검증, 검증 절차·결과 기록)
- [x] selector 생성기 및 스토리지 모듈 단위 테스트 통과 (Vitest 67건, 2026-07-19), 전체 code coverage 85% 이상 (statements 94%+)
- [ ] MV3 manifest 검증 통과 (Chrome 확장 로드 시 경고·오류 0건)
- [ ] 외부 network 요청 0건 (DevTools Network 패널로 확인 — N2)
- [ ] LSP 품질 게이트 통과: error 0, type error 0, lint error 0
- [ ] TRUST 5 검증 통과 (Tested / Readable / Understandable / Secured / Trackable)

## 4. 검증 방법 및 도구

- **단위 테스트**: Vitest — selector 생성기(순수 함수), 매크로 스키마 CRUD(step 삭제 포함)
- **수동 시나리오 검증**: Chrome 개발자 모드에 로컬 빌드 로드 후 시나리오 1~5 및 edge case 표 수행
- **network 검증**: DevTools Network 패널에서 확장 컨텍스트의 외부 요청 부재 확인
- **E2E 자동화**: 본 SPEC 범위 외 (Non-goal 아님, 수동 검증으로 대체 — 향후 SPEC에서 도입 가능)

// @SPEC:MACRO-001 U1 — 매크로/step 스키마 및 메시지 프로토콜 정의

export type StepType = 'click' | 'input' | 'keypress' | 'navigation';

export interface Step {
  type: StepType;
  /**
   * element 대상 step의 multi-fallback selector 배열 (U3).
   * 우선순위: id → data-* 속성 → text content → CSS path.
   * navigation step은 빈 배열.
   * 항목 형식: CSS selector 문자열 또는 "text=태그|텍스트" (text content 매칭).
   */
  selectors: string[];
  /** input step의 최종 입력값. password 필드는 값 미기록 (N4) */
  value?: string;
  /** navigation step의 대상 URL */
  url?: string;
}

export interface Macro {
  id: string;
  name: string;
  createdAt: number;
  steps: Step[];
}

// ---- 세션 상태 (S3: chrome.storage.session에 보존) ----

export type SessionMode = 'idle' | 'recording' | 'playing';

export interface SessionState {
  mode: SessionMode;
  /** 녹화/재생 대상 탭 */
  tabId: number | null;
  /** 녹화 중 수집된 step (녹화 중지 시 매크로로 영속화) */
  steps: Step[];
  /** navigation step 중복 기록 방지용 마지막 URL */
  lastUrl: string | null;
}

/** 재생 결과 (N1: 실패 step 번호와 사유 표시) */
export interface PlayResult {
  ok: boolean;
  /** 1부터 시작하는 실패 step 번호 */
  failedStepIndex?: number;
  error?: string;
  /** password 필드 직접 입력 안내 등 (N4) */
  warnings: string[];
}

// ---- 메시지 프로토콜 (popup/content ↔ background) ----

export type RuntimeMessage =
  | { type: 'START_RECORDING'; tabId: number; url: string }
  | { type: 'STOP_RECORDING'; name: string }
  | { type: 'DISCARD_RECORDING' }
  | { type: 'PLAY_MACRO'; macroId: string; tabId: number }
  | { type: 'GET_SESSION' }
  | { type: 'RECORD_STEP'; step: Step }
  | { type: 'CONTENT_READY'; url: string };

export type TabMessage =
  | { type: 'PING' }
  | { type: 'SET_CAPTURE'; capture: boolean }
  | { type: 'EXEC_STEP'; step: Step; stepIndex: number };

export interface ExecStepResponse {
  ok: boolean;
  warning?: string;
  error?: string;
}

/** chrome.storage.session 키 */
export const SESSION_KEY = 'session';
export const PLAY_RESULT_KEY = 'lastPlayResult';

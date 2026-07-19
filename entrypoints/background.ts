// @SPEC:MACRO-001 E2, E3, E4, S2, S3, N1 — 세션 관리·메시지 라우팅·재생 오케스트레이션
import { defineBackground } from 'wxt/utils/define-background';
import { browser } from 'wxt/browser';
import { createMacro, saveMacro, getMacro } from '../utils/storage';
import type {
  ExecStepResponse,
  Macro,
  PlayResult,
  RuntimeMessage,
  SessionMode,
  SessionState,
  Step,
  TabMessage,
} from '../utils/types';
import { SESSION_KEY, PLAY_RESULT_KEY } from '../utils/types';

const IDLE_SESSION: SessionState = { mode: 'idle', tabId: null, steps: [], lastUrl: null };
const STEP_TIMEOUT_MS = 10_000;
const CONTENT_READY_TIMEOUT_MS = 10_000;
const NAVIGATION_SETTLE_TIMEOUT_MS = 3_000;
const RETRY_INTERVAL_MS = 200;

// ---- 세션 상태 (S3: service worker idle 종료 대비, storage.session에만 보존) ----

async function getSession(): Promise<SessionState> {
  const result = await browser.storage.session.get(SESSION_KEY);
  return (result[SESSION_KEY] as SessionState | undefined) ?? { ...IDLE_SESSION, steps: [] };
}

async function setSession(session: SessionState): Promise<void> {
  await browser.storage.session.set({ [SESSION_KEY]: session });
  await updateBadge(session.mode);
}

// S2: 확장 아이콘 badge에 REC / PLAY 표시
async function updateBadge(mode: SessionMode): Promise<void> {
  const text = mode === 'recording' ? 'REC' : mode === 'playing' ? 'PLAY' : '';
  await browser.action.setBadgeText({ text });
  if (text) {
    await browser.action.setBadgeBackgroundColor({
      color: mode === 'recording' ? '#d93025' : '#1a73e8',
    });
  }
}

// ---- 탭 통신 유틸 ----

async function sendToTab(tabId: number, message: TabMessage): Promise<ExecStepResponse> {
  return (await browser.tabs.sendMessage(tabId, message)) as ExecStepResponse;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** content script가 응답할 때까지 PING 재시도 (navigation 직후 재주입 대기) */
async function ensureContentReady(tabId: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await sendToTab(tabId, { type: 'PING' });
      if (res?.ok) return;
    } catch {
      // content script 미준비 — 재시도
    }
    if (Date.now() >= deadline) {
      throw new Error('페이지의 content script에 연결할 수 없습니다');
    }
    await delay(RETRY_INTERVAL_MS);
  }
}

async function waitForTabComplete(tabId: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const tab = await browser.tabs.get(tabId);
    if (tab.status === 'complete') return;
    if (Date.now() >= deadline) {
      throw new Error('페이지 로딩이 완료되지 않았습니다');
    }
    await delay(RETRY_INTERVAL_MS);
  }
}

// ---- 재생 (E4, S1, N1) ----

async function execNavigationStep(tabId: number, step: Step): Promise<void> {
  if (!step.url) throw new Error('navigation step에 url이 없습니다');
  // 직전 click step이 이미 페이지 이동을 유발했을 수 있으므로 잠시 도달 여부를 확인
  const deadline = Date.now() + NAVIGATION_SETTLE_TIMEOUT_MS;
  let reached = false;
  while (Date.now() < deadline) {
    const tab = await browser.tabs.get(tabId);
    if (tab.url === step.url) {
      reached = true;
      break;
    }
    await delay(RETRY_INTERVAL_MS);
  }
  if (!reached) {
    await browser.tabs.update(tabId, { url: step.url });
  }
  await waitForTabComplete(tabId, STEP_TIMEOUT_MS);
}

async function finishPlay(result: PlayResult): Promise<void> {
  await browser.storage.session.set({ [PLAY_RESULT_KEY]: result });
  await setSession({ ...IDLE_SESSION, steps: [] });
}

async function playMacro(macro: Macro, tabId: number): Promise<void> {
  await browser.storage.session.remove(PLAY_RESULT_KEY);
  await setSession({ mode: 'playing', tabId, steps: [], lastUrl: null });
  const warnings: string[] = [];

  for (let i = 0; i < macro.steps.length; i++) {
    const step = macro.steps[i]!;
    const stepNumber = i + 1;
    try {
      if (step.type === 'navigation') {
        await execNavigationStep(tabId, step);
      } else {
        await ensureContentReady(tabId, CONTENT_READY_TIMEOUT_MS);
        const res = await sendToTab(tabId, { type: 'EXEC_STEP', step, stepIndex: stepNumber });
        if (!res?.ok) {
          throw new Error(res?.error ?? 'unknown error');
        }
        if (res.warning) {
          warnings.push(`step ${stepNumber}: ${res.warning}`);
        }
      }
    } catch (err) {
      // N1: 실패 즉시 중단, 실패 step 번호와 사유 보존
      const message = err instanceof Error ? err.message : String(err);
      await finishPlay({ ok: false, failedStepIndex: stepNumber, error: message, warnings });
      return;
    }
  }
  await finishPlay({ ok: true, warnings });
}

// ---- 메시지 처리 ----

async function handleMessage(
  message: RuntimeMessage,
  sender: { tab?: { id?: number } },
): Promise<unknown> {
  const session = await getSession();

  switch (message.type) {
    case 'START_RECORDING': {
      await setSession({ mode: 'recording', tabId: message.tabId, steps: [], lastUrl: message.url });
      try {
        await sendToTab(message.tabId, { type: 'SET_CAPTURE', capture: true });
      } catch {
        await setSession({ ...IDLE_SESSION, steps: [] });
        return { ok: false, error: '이 페이지에서는 녹화를 시작할 수 없습니다' };
      }
      return { ok: true };
    }

    case 'STOP_RECORDING': {
      // E3: 이름과 함께 저장
      if (session.tabId !== null) {
        await sendToTab(session.tabId, { type: 'SET_CAPTURE', capture: false }).catch(() => {});
      }
      const macro = createMacro(message.name, session.steps);
      await saveMacro(macro);
      await setSession({ ...IDLE_SESSION, steps: [] });
      return { ok: true, macroId: macro.id };
    }

    case 'DISCARD_RECORDING': {
      if (session.tabId !== null) {
        await sendToTab(session.tabId, { type: 'SET_CAPTURE', capture: false }).catch(() => {});
      }
      await setSession({ ...IDLE_SESSION, steps: [] });
      return { ok: true };
    }

    case 'PLAY_MACRO': {
      const macro = await getMacro(message.macroId);
      if (!macro) return { ok: false, error: '매크로를 찾을 수 없습니다' };
      if (session.mode !== 'idle') return { ok: false, error: '녹화 또는 재생이 진행 중입니다' };
      // 재생은 비동기로 진행하고 결과는 storage.session(PLAY_RESULT_KEY)으로 전달
      void playMacro(macro, message.tabId);
      return { ok: true };
    }

    case 'GET_SESSION':
      return { ok: true, session };

    case 'RECORD_STEP': {
      // R5: content script가 즉시 전송한 step을 세션에 누적
      if (session.mode === 'recording' && sender.tab?.id === session.tabId) {
        session.steps.push(message.step);
        await setSession(session);
      }
      return { ok: true };
    }

    case 'CONTENT_READY': {
      // E2/S3: navigation 후 새 페이지에서 캡처 재개 여부 응답
      const capture = session.mode === 'recording' && sender.tab?.id === session.tabId;
      return { ok: true, capture };
    }
  }
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    handleMessage(message as RuntimeMessage, sender)
      .then(sendResponse)
      .catch((err: unknown) => {
        const errorMessage = err instanceof Error ? err.message : String(err);
        sendResponse({ ok: false, error: errorMessage });
      });
    return true;
  });

  // E2: 녹화 중 page navigation 발생 시 navigation step 기록
  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    void (async () => {
      const session = await getSession();
      if (session.mode !== 'recording' || tabId !== session.tabId) return;
      const url = changeInfo.url ?? (changeInfo.status === 'complete' ? tab.url : undefined);
      if (!url || url === session.lastUrl) return;
      session.steps.push({ type: 'navigation', selectors: [], url });
      session.lastUrl = url;
      await setSession(session);
    })();
  });

  // 녹화 대상 탭이 닫히면 세션 폐기
  browser.tabs.onRemoved.addListener((tabId) => {
    void (async () => {
      const session = await getSession();
      if (session.mode !== 'idle' && session.tabId === tabId) {
        await setSession({ ...IDLE_SESSION, steps: [] });
      }
    })();
  });
});

// @SPEC:MACRO-001 E1, E3, E4, E5, E6, S2, N1 — popup UI (vanilla TS)
import { browser } from 'wxt/browser';
import { listMacros, getMacro, deleteMacro, deleteStep } from '../../utils/storage';
import type { Macro, PlayResult, RuntimeMessage, SessionState, Step } from '../../utils/types';
import { PLAY_RESULT_KEY } from '../../utils/types';

type View = { name: 'list' } | { name: 'naming' } | { name: 'detail'; macroId: string };

interface BackgroundResponse {
  ok: boolean;
  error?: string;
  session?: SessionState;
}

let view: View = { name: 'list' };
/** 삭제 확인 대기 중인 매크로 id (E6: 확인 후 삭제) */
let pendingDeleteId: string | null = null;
/** E3: 이름 미입력 시 폐기 확인 표시 여부 */
let confirmDiscard = false;
let noticeMessage: { text: string; isError: boolean } | null = null;

const app = document.getElementById('app')!;

function sendMessage(message: RuntimeMessage): Promise<BackgroundResponse> {
  return browser.runtime.sendMessage(message) as Promise<BackgroundResponse>;
}

async function getActiveTab(): Promise<{ id?: number; url?: string } | undefined> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const btn = el('button', className, label);
  btn.addEventListener('click', onClick);
  return btn;
}

function setNotice(text: string, isError = false): void {
  noticeMessage = { text, isError };
}

function describeStep(step: Step, index: number): string {
  const target = step.selectors[0] ?? '';
  switch (step.type) {
    case 'click':
      return `${index + 1}. 클릭 — ${target}`;
    case 'input':
      return step.value === undefined
        ? `${index + 1}. 입력 (password, 값 미기록) — ${target}`
        : `${index + 1}. 입력 "${step.value}" — ${target}`;
    case 'keypress':
      return `${index + 1}. Enter — ${target}`;
    case 'navigation':
      return `${index + 1}. 페이지 이동 — ${step.url ?? ''}`;
  }
}

// ---- 액션 핸들러 ----

async function startRecording(): Promise<void> {
  const tab = await getActiveTab();
  if (!tab?.id) {
    setNotice('활성 탭을 찾을 수 없습니다', true);
    return render();
  }
  const res = await sendMessage({ type: 'START_RECORDING', tabId: tab.id, url: tab.url ?? '' });
  if (!res.ok) {
    setNotice(res.error ?? '녹화를 시작할 수 없습니다', true);
  }
  return render();
}

async function saveRecording(name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) {
    // E3: 이름 미입력 시 저장하지 않고 폐기 여부 확인
    confirmDiscard = true;
    return render();
  }
  const res = await sendMessage({ type: 'STOP_RECORDING', name: trimmed });
  view = { name: 'list' };
  confirmDiscard = false;
  setNotice(res.ok ? `"${trimmed}" 매크로를 저장했습니다` : (res.error ?? '저장에 실패했습니다'), !res.ok);
  return render();
}

async function discardRecording(): Promise<void> {
  await sendMessage({ type: 'DISCARD_RECORDING' });
  view = { name: 'list' };
  confirmDiscard = false;
  setNotice('녹화를 폐기했습니다');
  return render();
}

async function playMacro(macroId: string): Promise<void> {
  const tab = await getActiveTab();
  if (!tab?.id) {
    setNotice('활성 탭을 찾을 수 없습니다', true);
    return render();
  }
  await browser.storage.session.remove(PLAY_RESULT_KEY);
  const res = await sendMessage({ type: 'PLAY_MACRO', macroId, tabId: tab.id });
  if (!res.ok) {
    setNotice(res.error ?? '재생을 시작할 수 없습니다', true);
  }
  return render();
}

// ---- 렌더링 ----

function renderPlayResult(container: HTMLElement, playResult: PlayResult | undefined): void {
  if (!playResult) return;
  const box = el('div', playResult.ok ? 'notice' : 'notice error');
  box.append(
    el('div', undefined, playResult.ok
      ? '재생이 완료되었습니다'
      : `step ${playResult.failedStepIndex} 실패: ${playResult.error}`),
  );
  if (playResult.warnings.length > 0) {
    const list = el('ul', 'warning-list');
    for (const warning of playResult.warnings) {
      list.append(el('li', undefined, warning));
    }
    box.append(list);
  }
  box.append(
    button('닫기', '', () => {
      void browser.storage.session.remove(PLAY_RESULT_KEY).then(render);
    }),
  );
  container.append(box);
}

function renderNamingView(container: HTMLElement): void {
  const form = el('div', 'name-form');
  form.append(el('div', undefined, '매크로 이름을 입력해 주세요'));
  const input = el('input');
  input.placeholder = '예: 로그인 매크로';
  form.append(input);

  if (confirmDiscard) {
    form.append(el('div', 'notice error', '이름이 입력되지 않았습니다. 녹화를 폐기하시겠습니까?'));
    const row = el('div', 'button-row');
    row.append(
      button('폐기', 'danger', () => void discardRecording()),
      button('계속 입력', '', () => {
        confirmDiscard = false;
        void render();
      }),
    );
    form.append(row);
  } else {
    const row = el('div', 'button-row');
    row.append(
      button('저장', 'primary', () => void saveRecording(input.value)),
      button('폐기', 'danger', () => void discardRecording()),
    );
    form.append(row);
  }
  container.append(form);
}

function renderMacroList(container: HTMLElement, macros: Macro[], busy: boolean): void {
  if (macros.length === 0) {
    container.append(el('div', 'empty', '저장된 매크로가 없습니다'));
    return;
  }
  const list = el('ul', 'macro-list');
  for (const macro of macros) {
    const item = el('li');
    const name = el('span', 'macro-name', macro.name);
    name.title = macro.name;
    item.append(name);
    item.append(el('span', 'macro-date', new Date(macro.createdAt).toLocaleDateString('ko-KR')));

    if (pendingDeleteId === macro.id) {
      // E6: 확인 후 삭제
      item.append(
        button('삭제 확인', 'danger', () => {
          void deleteMacro(macro.id).then(() => {
            pendingDeleteId = null;
            setNotice(`"${macro.name}" 매크로를 삭제했습니다`);
            return render();
          });
        }),
        button('취소', '', () => {
          pendingDeleteId = null;
          void render();
        }),
      );
    } else {
      const playBtn = button('재생', 'primary', () => void playMacro(macro.id));
      playBtn.disabled = busy;
      item.append(
        playBtn,
        button('상세', '', () => {
          view = { name: 'detail', macroId: macro.id };
          void render();
        }),
        button('삭제', '', () => {
          pendingDeleteId = macro.id;
          void render();
        }),
      );
    }
    list.append(item);
  }
  container.append(list);
}

async function renderDetailView(container: HTMLElement, macroId: string): Promise<void> {
  const macro = await getMacro(macroId);
  if (!macro) {
    view = { name: 'list' };
    setNotice('매크로를 찾을 수 없습니다', true);
    return render();
  }
  const toolbar = el('div', 'toolbar');
  toolbar.append(
    button('← 목록', '', () => {
      view = { name: 'list' };
      void render();
    }),
  );
  container.append(toolbar, el('div', 'macro-name', macro.name));

  if (macro.steps.length === 0) {
    container.append(el('div', 'empty', 'step이 없습니다'));
    return;
  }
  const list = el('ul', 'step-list');
  macro.steps.forEach((step, index) => {
    const item = el('li');
    const desc = el('span', 'step-desc', describeStep(step, index));
    desc.title = describeStep(step, index);
    item.append(desc);
    item.append(
      // E5: 개별 step 삭제 — 즉시 영속화
      button('삭제', '', () => {
        void deleteStep(macro.id, index).then(() => render());
      }),
    );
    list.append(item);
  });
  container.append(list);
}

async function render(): Promise<void> {
  const stateRes = await sendMessage({ type: 'GET_SESSION' }).catch(() => undefined);
  const session: SessionState = stateRes?.session ?? {
    mode: 'idle',
    tabId: null,
    steps: [],
    lastUrl: null,
  };
  const stored = await browser.storage.session.get(PLAY_RESULT_KEY);
  const playResult = stored[PLAY_RESULT_KEY] as PlayResult | undefined;

  app.replaceChildren();

  // S2: popup에 현재 상태(REC / PLAY) 표시
  const header = el('header');
  header.append(el('h1', undefined, '매크로 레코더'));
  if (session.mode === 'recording') {
    header.append(el('span', 'status-badge rec', 'REC'));
  } else if (session.mode === 'playing') {
    header.append(el('span', 'status-badge play', 'PLAY'));
  }
  app.append(header);

  const main = el('main');
  app.append(main);

  if (noticeMessage) {
    main.append(el('div', noticeMessage.isError ? 'notice error' : 'notice', noticeMessage.text));
    noticeMessage = null;
  }
  renderPlayResult(main, playResult);

  if (view.name === 'naming' && session.mode === 'recording') {
    renderNamingView(main);
    return;
  }
  if (view.name === 'detail') {
    await renderDetailView(main, view.macroId);
    return;
  }

  view = { name: 'list' };
  const toolbar = el('div', 'toolbar');
  if (session.mode === 'recording') {
    toolbar.append(
      button('녹화 중지', 'danger', () => {
        view = { name: 'naming' };
        void render();
      }),
      el('span', 'macro-date', `기록된 step: ${session.steps.length}개`),
    );
  } else {
    const recordBtn = button('녹화 시작', 'primary', () => void startRecording());
    recordBtn.disabled = session.mode !== 'idle';
    toolbar.append(recordBtn);
  }
  main.append(toolbar);

  const macros = await listMacros();
  renderMacroList(main, macros, session.mode !== 'idle');
}

// 세션 상태·재생 결과 변경 시 자동 갱신 (재생 종료, 녹화 step 수 갱신 등)
browser.storage.onChanged.addListener((_changes, areaName) => {
  if (areaName === 'session') {
    void render();
  }
});

void render();

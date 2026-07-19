// @SPEC:MACRO-001 E1, E2, S3, R5 — Recorder/Player를 페이지에 연결하는 content script
import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { createRecorder } from '../utils/recorder';
import { executeStep } from '../utils/executor';
import type { Step, TabMessage } from '../utils/types';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    const recorder = createRecorder((step: Step) => {
      // R5: 캡처 즉시 service worker로 전송 — 로컬 버퍼링 금지
      void browser.runtime.sendMessage({ type: 'RECORD_STEP', step }).catch(() => {
        // 확장 컨텍스트 무효화(재로드 등) 시 무시
      });
    });

    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      const msg = message as TabMessage;
      switch (msg.type) {
        case 'PING':
          sendResponse({ ok: true });
          return;
        case 'SET_CAPTURE':
          // N3: capture=false 시 모든 이벤트 리스너 해제
          if (msg.capture) {
            recorder.start();
          } else {
            recorder.stop();
          }
          sendResponse({ ok: true });
          return;
        case 'EXEC_STEP':
          executeStep(msg.step)
            .then((result) => sendResponse({ ok: true, warning: result.warning }))
            .catch((err: unknown) => {
              const errorMessage = err instanceof Error ? err.message : String(err);
              sendResponse({ ok: false, error: errorMessage });
            });
          return true;
      }
    });

    // E2/S3: 페이지 로드 시 진행 중인 녹화 세션이 있으면 캡처 재개
    void browser.runtime
      .sendMessage({ type: 'CONTENT_READY', url: location.href })
      .then((res) => {
        if ((res as { capture?: boolean } | undefined)?.capture) {
          recorder.start();
        }
      })
      .catch(() => {});
  },
});

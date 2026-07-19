import { defineConfig } from 'wxt';

// @SPEC:MACRO-001 U2 — Manifest V3, remote code 없음
// permissions: storage, tabs, scripting, activeTab + host_permissions <all_urls>
export default defineConfig({
  imports: false,
  manifest: {
    name: '브라우저 매크로 레코더',
    description:
      '브라우저 액션(클릭, 텍스트 입력, Enter, 페이지 이동)을 녹화하고 이름을 붙여 저장한 뒤 재생하는 개인용 매크로 도구',
    permissions: ['storage', 'tabs', 'scripting', 'activeTab'],
    host_permissions: ['<all_urls>'],
  },
});

// @SPEC:MACRO-001 U1, E5, E6 — chrome.storage.local 매크로 CRUD
import { browser } from 'wxt/browser';
import type { Macro, Step } from './types';

/** storage.local key = 매크로 id. 접두사로 매크로 항목을 식별한다 */
export const MACRO_KEY_PREFIX = 'macro_';

export function isMacroKey(key: string): boolean {
  return key.startsWith(MACRO_KEY_PREFIX);
}

/** U1 스키마 {id, name, createdAt, steps[]}로 새 매크로 객체 생성 */
export function createMacro(name: string, steps: Step[]): Macro {
  return {
    id: `${MACRO_KEY_PREFIX}${crypto.randomUUID()}`,
    name,
    createdAt: Date.now(),
    steps,
  };
}

export async function saveMacro(macro: Macro): Promise<void> {
  await browser.storage.local.set({ [macro.id]: macro });
}

export async function getMacro(id: string): Promise<Macro | null> {
  const result = await browser.storage.local.get(id);
  return (result[id] as Macro | undefined) ?? null;
}

/** 저장된 전체 매크로 목록 (최신 생성 순) */
export async function listMacros(): Promise<Macro[]> {
  const all = await browser.storage.local.get(null);
  return Object.entries(all)
    .filter(([key]) => isMacroKey(key))
    .map(([, value]) => value as Macro)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** E6: 매크로 삭제 */
export async function deleteMacro(id: string): Promise<void> {
  await browser.storage.local.remove(id);
}

/**
 * E5: 개별 step 삭제 후 즉시 영속화.
 * @param stepIndex 0부터 시작하는 step 인덱스
 */
export async function deleteStep(macroId: string, stepIndex: number): Promise<Macro> {
  const macro = await getMacro(macroId);
  if (!macro) {
    throw new Error(`macro not found: ${macroId}`);
  }
  if (stepIndex < 0 || stepIndex >= macro.steps.length) {
    throw new Error(`step index out of range: ${stepIndex}`);
  }
  macro.steps.splice(stepIndex, 1);
  await saveMacro(macro);
  return macro;
}

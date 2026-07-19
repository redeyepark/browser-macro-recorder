// @TEST:MACRO-001 U1, E5, E6 — 매크로 스토리지 CRUD 단위 테스트
import { describe, it, expect, beforeEach } from 'vitest';
import { fakeBrowser } from 'wxt/testing';
import {
  createMacro,
  saveMacro,
  getMacro,
  listMacros,
  deleteMacro,
  deleteStep,
  isMacroKey,
  MACRO_KEY_PREFIX,
} from '../utils/storage';
import type { Step } from '../utils/types';

const sampleSteps: Step[] = [
  { type: 'click', selectors: ['#btn'] },
  { type: 'input', selectors: ['#name'], value: 'hello' },
  { type: 'keypress', selectors: ['#name'] },
];

beforeEach(() => {
  fakeBrowser.reset();
});

describe('createMacro (U1 스키마)', () => {
  it('id, name, createdAt, steps 필드를 가진 매크로를 생성한다', () => {
    const macro = createMacro('테스트매크로', sampleSteps);
    expect(macro.id).toMatch(new RegExp(`^${MACRO_KEY_PREFIX}`));
    expect(macro.name).toBe('테스트매크로');
    expect(typeof macro.createdAt).toBe('number');
    expect(macro.steps).toEqual(sampleSteps);
  });

  it('매크로마다 고유한 id를 생성한다', () => {
    const a = createMacro('a', []);
    const b = createMacro('b', []);
    expect(a.id).not.toBe(b.id);
  });
});

describe('saveMacro / getMacro', () => {
  it('저장한 매크로를 id로 조회할 수 있다', async () => {
    const macro = createMacro('저장테스트', sampleSteps);
    await saveMacro(macro);
    const loaded = await getMacro(macro.id);
    expect(loaded).toEqual(macro);
  });

  it('없는 id 조회 시 null을 반환한다', async () => {
    expect(await getMacro('macro_missing')).toBeNull();
  });
});

describe('listMacros', () => {
  it('매크로 key만 필터링하여 최신 생성 순으로 반환한다', async () => {
    const older = { ...createMacro('old', []), createdAt: 1000 };
    const newer = { ...createMacro('new', []), createdAt: 2000 };
    await saveMacro(older);
    await saveMacro(newer);
    // 매크로가 아닌 항목은 목록에서 제외되어야 한다
    await fakeBrowser.storage.local.set({ otherKey: { foo: 'bar' } });

    const macros = await listMacros();
    expect(macros.map((m) => m.name)).toEqual(['new', 'old']);
  });

  it('저장된 매크로가 없으면 빈 배열을 반환한다', async () => {
    expect(await listMacros()).toEqual([]);
  });
});

describe('deleteMacro (E6)', () => {
  it('매크로를 storage.local에서 제거한다', async () => {
    const macro = createMacro('삭제대상', sampleSteps);
    await saveMacro(macro);
    await deleteMacro(macro.id);
    expect(await getMacro(macro.id)).toBeNull();
  });
});

describe('deleteStep (E5)', () => {
  it('지정한 step을 제거하고 즉시 영속화한다', async () => {
    const macro = createMacro('step삭제', sampleSteps);
    await saveMacro(macro);

    const updated = await deleteStep(macro.id, 1);
    expect(updated.steps).toHaveLength(2);
    expect(updated.steps.map((s) => s.type)).toEqual(['click', 'keypress']);

    // storage에서 다시 읽어도 삭제 상태가 유지되어야 한다 (영속화 검증)
    const reloaded = await getMacro(macro.id);
    expect(reloaded?.steps).toHaveLength(2);
    expect(reloaded?.steps.map((s) => s.type)).toEqual(['click', 'keypress']);
  });

  it('없는 매크로에 대해 오류를 던진다', async () => {
    await expect(deleteStep('macro_missing', 0)).rejects.toThrow('macro not found');
  });

  it('범위를 벗어난 인덱스에 대해 오류를 던진다', async () => {
    const macro = createMacro('범위검증', sampleSteps);
    await saveMacro(macro);
    await expect(deleteStep(macro.id, 3)).rejects.toThrow('out of range');
    await expect(deleteStep(macro.id, -1)).rejects.toThrow('out of range');
  });
});

describe('isMacroKey', () => {
  it('매크로 접두사 key만 참으로 판별한다', () => {
    expect(isMacroKey('macro_abc')).toBe(true);
    expect(isMacroKey('session')).toBe(false);
  });
});

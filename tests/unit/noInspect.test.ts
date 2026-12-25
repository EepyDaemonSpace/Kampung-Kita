/** The developer tools shortcuts are stopped, and everyday ones are not. */
import { describe, expect, it } from 'vitest';
import { isDevShortcut } from '@/app/noInspect';

const press = (code: string, mods: string[] = []) => ({
  code,
  ctrlKey: mods.includes('ctrl'),
  metaKey: mods.includes('cmd'),
  shiftKey: mods.includes('shift'),
  altKey: mods.includes('alt'),
});

describe('developer tools shortcuts', () => {
  it('are recognised on Windows and Mac', () => {
    for (const keys of [press('F12'), press('KeyI', ['ctrl', 'shift']), press('KeyJ', ['cmd', 'alt']), press('KeyC', ['ctrl', 'shift']), press('KeyU', ['ctrl'])]) {
      expect(isDevShortcut(keys)).toBe(true);
    }
  });

  it('leave copy, reload, zoom and plain typing alone', () => {
    for (const keys of [press('KeyC', ['ctrl']), press('KeyC', ['cmd']), press('KeyR', ['ctrl', 'shift']), press('Equal', ['ctrl']), press('KeyI')]) {
      expect(isDevShortcut(keys)).toBe(false);
    }
  });
});

import { expect } from '@playwright/test';
import { controls } from './participant-controls';

export async function visibleSelection(ui: ReturnType<typeof controls>, names: string[]) {
  await ui.selection(names);
  await expect(ui.count).toBeVisible();
  for (const name of names) await expect(ui.chip(name)).toBeVisible();
}

import { expect } from '@playwright/test';
import type { channelWizard } from '../call-history/group-channel-form';

export async function pasteGroupDescription(
  { description, counter, form }: Pick<ReturnType<typeof channelWizard>, 'description' | 'counter' | 'form'>,
  text: string,
) {
  await expect(description).toHaveValue('');
  await description.focus();
  await description.press('ControlOrMeta+v');
  await expect(description, 'Точное описание группы после вставки').toHaveValue(text);
  await expect(counter).toHaveText('220');
  return form.getByText(/^220\s*\/\s*220$/);
}

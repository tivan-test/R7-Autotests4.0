// Источник: Ввод ручных tests, строка 46909881-c84b-4563-bba0-5d7f23d3b1c6
// Редакция: 36b27e80f9d6bc2d2c236669e24e9fb5593729921dee32e6b17845df73170b19
import { expect, test } from '@playwright/test';
import { closeOptionalInvite } from '../fixtures/creation-options/group-creation';
import { withRoleGroup } from '../fixtures/selected-members/revisions/6c4e7f7d9015f593/participants';
import { infoPanel,openGroup } from '../fixtures/conferences/group';
import { editor } from '../fixtures/group-files/settings';

test('RG-0152 Сравнить реальные права П2 и П3 на настройки', {
  tag: ['@regress', '@accounts-3'],
}, async ({ page, browser }, testInfo) => {
  await withRoleGroup(page,browser,testInfo,false,async ({name,second,third,submit}) => {
    await submit(); await closeOptionalInvite(page);
    const panels=await test.step('1. На П2 и на П3 открыть информацию об этой группе.', async () => {
      return Promise.all([second,third].map(async actor => { await openGroup(actor,name); return infoPanel(actor,name); }));
    });
    await test.step('2. Сравнить доступ к её настройкам.', async () => {
      const admin=panels[0].getByTestId('action-button-open-room-settings');
      const member=panels[1].getByTestId('action-button-open-room-settings');
      // Ожидание 1: После шага 2 у П2 доступны настройки группы, у обычного участника П3 они недоступны.
      await expect(admin).toBeVisible(); await expect(admin).toBeEnabled();
      await admin.click();
      const settings = editor(second);
      await expect(settings.form).toBeVisible();
      await expect(settings.title).toBeVisible();
      await expect(settings.name).toHaveValue(name);
      await expect.poll(async () => !(await member.isVisible()) || !(await member.isEnabled())).toBe(true);
    });
  });
});

// Источник: Ввод ручных tests, строка 8d226b01-689f-4ad4-a606-1ea5e46cea1c
// Редакция: cca38cb6221797d68abfdeb51fadc0abf46432375e10b731331b10bb8043e606
import { expect, test } from '@playwright/test';
import { controls } from '../fixtures/member-selection/participant-controls';
import { advanceToParticipants } from '../fixtures/creation-options/group-members-step';
import { withCreatedGroup, closeOptionalInvite } from '../fixtures/creation-options/group-creation';
import { infoPanel, openGroup } from '../fixtures/conferences/group';
import { participantName } from '../fixtures/calls-and-stickers/call';

test('RG-0271 Подтвердить создание группы только для себя', {
  tag: ['@regress', '@accounts-1'],
}, async ({ page }, testInfo) => {
  await withCreatedGroup(page, testInfo, false, [], async (f,name,submit) => {
    await advanceToParticipants(f);
    const ui = controls(page, f.form);
    await f.create.click();
    await expect(ui.warning).toBeVisible();
    await test.step('1. В окне «Продолжить создание группы?» подтвердить создание.', () => submit(ui.warning.getByRole('button', { name: /^продолжить$/i })));
    await closeOptionalInvite(page);
    await test.step('2. В созданной группе открыть панель информации и список участников.', async () => {
      await openGroup(page,name);
      const info = await infoPanel(page,name);
      await expect(info.getByText('Вы создатель этой группы', { exact: true })).toBeVisible();
      await info.getByTestId('action-button-open-room-members').click();
      const members = page.getByTestId('info-panel-details').getByTestId('participant');
      // Ожидание 1: После шага 2 в группе с указанным названием ровно один участник — П1, у него отображается корона создателя.
      await expect(members).toHaveCount(1);
      await expect(members.getByTestId('participant-title')).toContainText(participantName(1));
      await expect(members.getByTestId('role-icon').and(page.locator('[data-state="admin"]'))).toBeVisible();
    });
    await page.goto(page.url());
  });
});

// Источник: Ввод ручных tests, строка 098bdcdf-3e18-42d2-884d-cf02554a4c0f
// Редакция: ff90c50146d15b8bbd547999cecbf73be65a4a5a6590bb2ffbb3a58e58237e18
import { expect, test } from '@playwright/test';
import { closeOptionalInvite, titleOf } from '../fixtures/creation-options/group-creation';
import { withGeneratedRoom } from '../fixtures/creation-options/generated-room';
import { participantName } from '../fixtures/calls-and-stickers/call';
import { infoPanel } from '../fixtures/conferences/group';
import { generatedNameFormat, isGeneratedName } from '../fixtures/generated-name';

test('RG-0279 Получить название при создании группы с пустым полем', {
  tag: ['@regress', '@accounts-2'],
}, async ({ page }, testInfo) => {
  const invited = participantName(2);
  await withGeneratedRoom(page, testInfo, invited, async (f, submit) => {
      await expect(f.name).toHaveValue('');
      await f.members();
      await test.step('1. Выбрать П2.', () => f.select(invited));
      await test.step('2. Нажать «Создать».', () => submit(f.create));
      await test.step('3. Если открылось приглашение, нажать «Закрыть».', () => closeOptionalInvite(page));
      await test.step('4. Открыть «Информация о группе» в только что созданном чате.', async () => {
        const title = titleOf(page);
        const format = generatedNameFormat('Встреча', 'minutes');
        if (process.env.R7_DRAFT_EVIDENCE) {
          const visible = (await title.innerText()).trim(), content = (await title.textContent() ?? '').trim();
          console.log('W08_WRITE_DOM '+JSON.stringify({generatedTitle:{visibleFormat:format.test(visible),contentFormat:format.test(content),same:visible===content}}));
        }
        await expect(title).toBeVisible();
        await expect(title).toHaveText(format, {useInnerText:true});
        const name = (await title.innerText()).trim();
        const info = await infoPanel(page,name);
        // Ожидание 1: После шага 4 в заголовке чата и в информации о группе отображается одно и то же непустое название в формате «Встреча_ДД.ММ.ГГГГ_чч:мм».
        expect(isGeneratedName(name, 'Встреча', 'minutes'), 'Корректная дата и время в названии «' + name + '»').toBe(true);
        await expect(info.getByTestId('chat-info-panel-room-info').getByText(name, { exact: true })).toBeVisible();
      });
  });
});

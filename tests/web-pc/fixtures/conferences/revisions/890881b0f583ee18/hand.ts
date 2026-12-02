import { expect, type Page } from '@playwright/test';
import { conference } from '../../../calls-and-stickers/revisions/27cdda669d13b44b/group-call';
import { participantName } from '../../../calls-and-stickers/call';
import { thirdName } from '../../group';

export function handControl(page: Page, group: string) {
  const view = conference(page, group).view;
  // Техдолг: .js-raise-hand; проверен: уникален и работает; нужен testid действия для изменения состояния руки.
  const button = view.locator('.js-raise-hand').filter({ visible: true });
  const isUp = () => button.evaluate(el => el.classList.contains('conference-tools__link--hand-active'));
  return {
    isUp,
    async set(up: boolean) {
      await expect(button).toBeVisible();
      if (await isUp() !== up) await button.click();
      await expect.poll(isUp).toBe(up);
    },
  };
}

export async function viewMember(page: Page, group: string, role: 1 | 3) {
  const call = conference(page, group);
  await expect(call.connected).toHaveText('3');
  // Техдолг: .group-contacts; проверен: уникален и работает; ConferenceParticipantPart. Нужен testid списка участников звонка.
  const members = page.locator('.group-contacts').filter({ visible: true });
  if (!(await members.isVisible())) {
    // Техдолг: .js-tools-show-participants; проверен: уникален и работает; CallControlBlock. Нужен testid кнопки списка участников.
    await call.view.locator('.js-tools-show-participants').filter({ visible: true }).click();
  }
  const rowFor = (name: string) => members.getByRole('listitem').filter({
    has: page.getByText(name, { exact: true }),
  });
  const peer = rowFor(participantName(2));
  await expect(peer).toBeVisible();
  if (role === 1) {
    const self = members.getByRole('listitem').filter({ hasText: participantName(1) });
    // Техдолг: .group-member__role--admin; проверен: уникален и работает; ConferenceParticipantPart. Нужен testid роли ведущего.
    await expect(self.locator('.group-member__role--admin').filter({ visible: true })).toBeVisible();
  }
  const guests = [peer];
  if (role === 3) guests.push(members.getByRole('listitem').filter({ hasText: thirdName() }));
  for (const attendee of guests) {
    await expect(attendee).toBeVisible();
    // Техдолг: .group-member__role--admin; проверен: уникален и работает; ConferenceParticipantPart. Нужен testid роли.
    await expect(attendee.locator('.group-member__role--admin').filter({ visible: true })).toBeHidden();
    // Техдолг: .group-member__role--speaker; проверен: уникален и работает; ConferenceParticipantPart. Нужен testid роли.
    await expect(attendee.locator('.group-member__role--speaker').filter({ visible: true })).toBeHidden();
    // Техдолг: .js-group-member-temp-speaker; проверен: уникален и работает; ConferenceParticipantPart. Нужен testid временной роли.
    await expect(attendee.locator('.js-group-member-temp-speaker').filter({ visible: true })).toBeHidden();
  }
  // Техдолг: .group-member__micro; проверен: уникален и работает; ConferenceMemberView обновляет индикатор ведущего на стороне наблюдателя.
  const microphone = rowFor(participantName(1)).locator('.group-member__micro');
  // Техдолг: .js-group-member-hand; проверен: уникален и работает; нужен testid индикатора поднятой руки в строке конкретного участника.
  const indicator = peer.locator('.js-group-member-hand').filter({ visible: true });
  return { row: peer, leaderMicrophoneOn: () => microphone.evaluate(el => el.classList.contains('group-member__micro--active')), indicator };
}

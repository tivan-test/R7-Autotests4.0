import { expect, type Browser, type Page, type TestInfo, type Locator } from '@playwright/test';
import { infoPanel, openGroup } from '../conferences/group';
import { withGroupPanel } from '../profile-settings/media-section';

export const sectionButtons = {
  'Фотографии': 'action-button-open-images', 'Файлы': 'action-button-open-files',
  'Аудиофайлы': 'action-button-open-audios', 'Видеофайлы': 'action-button-open-videos',
  'Документы': 'action-button-open-r7-documents', 'Ссылки': 'action-button-open-link',
  'Голосовые сообщения': 'action-button-open-voice-message',
};
export type AttachmentSection = keyof typeof sectionButtons;

async function enableJoinLink(owner: Page, name: string) {
  const panel = await infoPanel(owner, name);
  await panel.getByTestId('action-button-open-room-settings').click();
  // Техдолг: .popup--group-settings; проверен: уникален и работает; редактирование доступа по ссылке ModalEditLink.
  const form = owner.locator('.popup--group-settings').filter({ visible: true });
  await form.getByText('Доступ по ссылке', { exact: true }).click();
  const toggle = form.getByTestId('ext-link-switch-wrapper');
  await toggle.getByText('Внешняя ссылка', { exact: true }).click();
  await expect(toggle.getByRole('checkbox', { includeHidden: true })).toBeChecked();
  await form.getByRole('button', { name: 'Сохранить', exact: true }).click();
  // Техдолг: #invitation-modal; проверен: уникален и работает; ModalInvite появляется после создания ссылки.
  const invitation = owner.locator('#invitation-modal').filter({ visible: true });
  await expect(invitation).toBeVisible();
  await invitation.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await owner.goto('/chats');
  await openGroup(owner, name);
  const reopened = await infoPanel(owner, name);
  await expect(reopened.getByTestId('access-link-url')).toBeVisible();
}

export async function withAttachmentPanel(browser: Browser, page: Page, testInfo: TestInfo, variation: 'avatar' | 'link' | 'plain',
  body: (peer: Page, panel: Locator, name: string) => Promise<void>) {
  await withGroupPanel(browser, page, testInfo, variation === 'avatar', async (peer, panel) => {
    const chat = peer.getByTestId('chats-list').getByTestId('chat-item').and(peer.locator('[data-state="active"]'));
    const name = (await chat.getByTestId('chat-name').innerText()).trim();
    expect(name).toMatch(/^TEST_/);
    if (variation === 'link') await enableJoinLink(page, name);
    await expect(panel.getByTestId('chat-info-panel-room-info').getByText(name, { exact: true })).toBeVisible();
    await body(peer, panel, name);
  });
}

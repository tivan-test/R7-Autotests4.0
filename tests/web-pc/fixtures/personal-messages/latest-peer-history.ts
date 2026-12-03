import { type Page } from '@playwright/test';
import { participantName } from '../calls-and-stickers/call';
import { peerView } from '../chat-map/new-private-message';
import { openChatAtLatest } from '../chat-dialogs/latest-history';

// The receiving participant must start at the actual latest window before a new sticker can arrive there.
export async function latestPeerHistory(page: Page, standOrigin: string) {
  const { chat } = await openChatAtLatest(page, standOrigin, async () => {
    const history = await peerView(page);
    const chat = page.getByTestId('chats-list').getByTestId('chat-item').filter({
      has: page.getByTestId('chat-name').getByText(participantName(1), { exact: true }),
    });
    return { page, chat, history, chatUrl: page.url(), input: page.getByTestId('chat-keyboard-input'),
      attachment: page.getByTestId('chat-keyboard-attachment-button') };
  });
  return chat.history;
}

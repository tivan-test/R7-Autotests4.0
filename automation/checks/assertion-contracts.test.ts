import { afterAll, beforeAll, expect, test } from 'bun:test';
import { chromium, firefox, webkit, expect as webExpect, type Browser, type Page } from '@playwright/test';
import { browserProfile, coreBrowserIds } from '../runner/browsers';
import { cardTitle } from '../../tests/web-pc/fixtures/collaborative-documents/revisions/9bd03446b20fdebb/document-card-title';
import { observeCallReactionAttempt } from '../../tests/web-pc/fixtures/calls-and-stickers/call-reactions';
import { reactions } from '../../tests/web-pc/fixtures/group-numbers/rendered-message-reactions';
import { groupPermissions } from '../../tests/web-pc/fixtures/group-notifications/group-management';
import { setOption } from '../../tests/web-pc/fixtures/conferences/group';

import type { PeerChat } from '../../tests/web-pc/fixtures/chat';
import { inspectNamedPacks, stickerPicker } from '../../tests/web-pc/fixtures/message-composer/sticker-picker';
import { observeStickerCatalog } from '../../tests/web-pc/fixtures/message-composer/sticker-catalog';
import { confirmedAutoWordName } from '../../tests/web-pc/fixtures/shared-files/automatic-word';

let browser: Browser;
beforeAll(async () => {
  const requested = process.env.R7_ASSERTION_BROWSER;
  if (!requested) {
    browser = await chromium.launch();
    return;
  }
  const id = coreBrowserIds.find(id => id === requested);
  if (!id) throw Error(`Unknown assertion browser: ${requested}`);
  const profile = browserProfile(id, {});
  browser = await { chromium, firefox, webkit }[profile.engine].launch({ channel: profile.channel });
});
afterAll(async () => { await browser?.close(); });

async function withPage(body: (page: Page) => Promise<void>) {
  const context = await browser.newContext();
  try { await body(await context.newPage()); }
  finally { await context.close(); }
}

test('a Word card is verified by its rendered text-document icon', () => withPage(async page => {
  await page.setContent(`<div data-option="r7-document"><div class="r7DocumentFragment__QFvcN">
    <span class="title__ncK0H">TEST_Документ.docx</span>
    <svg class="fileIconByMimeType__yk8fv text__nH7Rd"><circle r="9" cx="10" cy="10"/></svg>
  </div></div>`);
  const row = page.locator('[data-option="r7-document"]');
  expect(await cardTitle(row, 'TEST_Документ.docx', 'doc')).toBe('TEST_Документ.docx');
}), 60_000);

const reactionText = 'TEST_Реакции_точное';
const neighborText = 'TEST_Другое_сообщение';
const reactionPalette = '<ul class="reactions__qOU86"><li><button>👍</button></li></ul>';

test('a reaction palette elsewhere cannot satisfy the menu of the selected message', () => withPage(async page => {
  await page.setContent(`<div data-testid="message-bubble-wrapper">
    <div data-testid="message-bubble" oncontextmenu="event.preventDefault(); document.getElementById('context-menu-wrapper').hidden=false">
      <span data-testid="message-text">TEST_Реакции_один</span>
    </div>
  </div>
  <div data-testid="unrelated-menu">${reactionPalette}</div>
  <div id="context-menu-wrapper" hidden><div data-testid="palette-slot"></div><ul data-testid="context-menu"><li>Ответить</li></ul></div>
  <template>${reactionPalette}</template>`);
  const message = reactions(page, 'TEST_Реакции_один');
  const unrelated = page.getByTestId('unrelated-menu').getByRole('button', { name: '👍', exact: true });
  await message.open();
  await webExpect(unrelated).toBeVisible();
  await webExpect(message.menu).toBeVisible();
  await webExpect(message.palette).toBeHidden();
  await page.getByTestId('palette-slot').evaluate(slot => slot.append(document.querySelector('template')!.content));
  await webExpect(message.choice('👍')).toBeVisible();
  await webExpect(unrelated).toBeVisible();
}), 60_000);

type ReactionAction = { control: 'item' | 'choice'; emoji: string; message: string };
type ReactionRole = 'owner' | 'peer';
type ReactionCount = readonly [emoji: string, count: number];

function reactionButtons(items: readonly ReactionCount[]) {
  return items.map(([emoji, count]) => `<button data-item="${emoji}"><span>${emoji}</span><span>${count}</span></button>`).join('');
}

async function prepareReactionView(page: Page, receive: (action: ReactionAction) => Promise<void> = async () => {}) {
  await page.context().exposeBinding('recordMessageReaction', ({ page: actor }, action: ReactionAction) => {
    expect(actor).toBe(page);
    return receive(action);
  });
  await page.setContent(`<div data-testid="messages-list" style="width:500px;height:250px;padding:40px">
    <div data-testid="message-bubble-wrapper">
      <div data-testid="message-bubble"><span data-testid="message-text">${reactionText}</span></div>
      <div data-testid="reaction-items"></div>
    </div>
    <div data-testid="message-bubble-wrapper">
      <div data-testid="message-bubble"><span data-testid="message-text">${neighborText}</span></div>
      ${reactionButtons([['👍', 2], ['🔥', 2]])}
    </div>
  </div>
  <div id="context-menu-wrapper" hidden>
    <div data-testid="palette-slot"><ul class="reactions__qOU86">
      <li><button data-choice="👍"><span>👍</span></button></li>
      <li data-testid="expander-slot"><button data-testid="expand-reactions" aria-label="Развернуть реакции"><span class="ui-kit-icon__see-more-icon--double-color">…</span></button></li>
      <li><button data-choice="🔥" hidden><span>🔥</span></button></li>
    </ul></div>
    <ul data-testid="context-menu"><li><button>Ответить</button></li></ul>
  </div>
  <div data-testid="unrelated-menu"><ul class="reactions__qOU86">
    <li><button aria-label="Развернуть реакции" onclick="if(event.isTrusted) this.dataset.clicked='yes'">
      <span class="ui-kit-icon__see-more-icon--double-color">…</span></button></li>
    <li><button onclick="if(event.isTrusted) this.dataset.clicked='yes'"><span>🔥</span></button></li>
  </ul></div><template data-testid="removed-expander"></template>
  <script>
    const history = document.querySelector('[data-testid="messages-list"]');
    const menu = document.getElementById('context-menu-wrapper');
    const messageText = bubble => bubble.querySelector('[data-testid="message-text"]').textContent;
    history.addEventListener('contextmenu', event => {
      const row = event.target.closest('[data-testid="message-bubble-wrapper"]');
      if (!row || !event.isTrusted) return;
      event.preventDefault();
      menu.dataset.message = messageText(row);
      menu.hidden = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      history.dataset.escape = 'yes';
      history.hidden = true;
      menu.hidden = true;
    });
    document.addEventListener('click', event => {
      if (!event.isTrusted) return;
      const button = event.target.closest('button');
      const row = event.target.closest('[data-testid="message-bubble-wrapper"]');
      if (history.contains(event.target) && !row) history.dataset.blankClick = 'trusted';
      if (!menu.contains(event.target)) menu.hidden = true;
      if (button?.dataset.testid === 'expand-reactions') {
        button.dataset.clicked = 'trusted';
        button.hidden = true;
        if (!button.dataset.inert) menu.querySelector('[data-choice="🔥"]').hidden = false;
      }
      if (button?.dataset.item && row) {
        window.recordMessageReaction({ control: 'item', emoji: button.dataset.item, message: messageText(row) });
      }
      if (button?.dataset.choice) {
        menu.hidden = true;
        window.recordMessageReaction({ control: 'choice', emoji: button.dataset.choice, message: menu.dataset.message });
      }
    });
  </script>`);
  return reactions(page, reactionText);
}

async function renderReactionCounts(page: Page, items: readonly ReactionCount[]) {
  await page.getByTestId('reaction-items').evaluate((slot, markup) => { slot.innerHTML = markup; }, reactionButtons(items));
}

async function withReactionPair(
  receive: (role: ReactionRole, action: ReactionAction, owner: Page, peer: Page) => Promise<void>,
  check: (ownerPage: Page, peerPage: Page, owner: ReturnType<typeof reactions>, peer: ReturnType<typeof reactions>) => Promise<void>,
) {
  await withPage(ownerPage => withPage(async peerPage => {
    expect(ownerPage.context()).not.toBe(peerPage.context());
    const owner = await prepareReactionView(ownerPage, action => receive('owner', action, ownerPage, peerPage));
    const peer = await prepareReactionView(peerPage, action => receive('peer', action, ownerPage, peerPage));
    await check(ownerPage, peerPage, owner, peer);
  }));
}

test('DOM-MESSAGE-REACTION SM-0119 counts the peer click on the owner message', async () => {
  const peerLike: ReactionAction = { control: 'item', emoji: '👍', message: reactionText };
  const clicks: ReactionAction[] = [];
  let deliverToOwner = false;
  await withReactionPair(async (role, action, ownerPage, peerPage) => {
    if (role !== 'peer' || action.control !== 'item' || action.emoji !== '👍' || action.message !== reactionText) return;
    await renderReactionCounts(peerPage, [['👍', 2]]);
    if (deliverToOwner) await renderReactionCounts(ownerPage, [['👍', 2]]);
    clicks.push(action);
  }, async (ownerPage, peerPage, owner, peer) => {
    await renderReactionCounts(ownerPage, [['👍', 1]]);
    await renderReactionCounts(peerPage, [['👍', 1]]);
    await owner.count('👍', 1);
    await peer.count('👍', 1);
    await peer.item('👍').click();
    await peer.count('👍', 2);
    await reactions(ownerPage, neighborText).count('👍', 2);
    await expect(owner.count('👍', 2)).rejects.toThrow('toBeVisible');
    await owner.count('👍', 1);
    expect(clicks).toEqual([peerLike]);

    deliverToOwner = true;
    await renderReactionCounts(peerPage, [['👍', 1]]);
    await peer.count('👍', 1);
    await peer.item('👍').click();
    await owner.count('👍', 2);
    await webExpect(owner.item('👍')).toHaveCount(1);
    await webExpect.poll(() => clicks).toEqual([peerLike, peerLike]);
  });
}, 60_000);

test('DOM-MESSAGE-REACTION RG-0190 requires an effective expander in the selected menu', async () => {
  const ownerFire: ReactionAction = { control: 'choice', emoji: '🔥', message: reactionText };
  const clicks: ReactionAction[] = [];
  await withReactionPair(async (role, action, ownerPage, peerPage) => {
    if (role !== 'owner' || action.control !== 'choice' || action.emoji !== '🔥' || action.message !== reactionText) return;
    await Promise.all([renderReactionCounts(ownerPage, [['🔥', 1]]), renderReactionCounts(peerPage, [['🔥', 1]])]);
    clicks.push(action);
  }, async (ownerPage, peerPage, owner, peer) => {
    await renderReactionCounts(ownerPage, [['👍', 1]]);
    await renderReactionCounts(peerPage, [['👍', 1]]);
    await peer.count('👍', 1);
    await ownerPage.bringToFront();
    ownerPage.setDefaultTimeout(3500);
    const expander = ownerPage.getByTestId('expand-reactions');
    const decoy = ownerPage.getByTestId('unrelated-menu');
    await owner.open();
    await webExpect(expander).toBeVisible();
    await webExpect(decoy.getByRole('button', { name: 'Развернуть реакции' })).toBeVisible();
    await webExpect(decoy.getByRole('button', { name: '🔥', exact: true })).toBeVisible();
    await expander.evaluate(control => document.querySelector<HTMLTemplateElement>('template')!.content.append(control));
    await webExpect(expander).toHaveCount(0);
    await owner.close();
    await expect(owner.open(true)).rejects.toThrow('see-more-icon--double-color');
    await webExpect(owner.menu).toBeVisible();
    await peer.count('👍', 1);
    await owner.close();

    await ownerPage.getByTestId('expander-slot').evaluate(slot => {
      const expander = document.querySelector('template')!.content.querySelector('button')!;
      expander.dataset.inert = 'yes';
      slot.append(expander);
    });
    await owner.open(true);
    await webExpect(expander).toHaveAttribute('data-clicked', 'trusted');
    await webExpect(owner.choice('🔥')).toBeHidden();
    await expect(owner.choice('🔥').click()).rejects.toThrow(/click: Timeout.*getByText\('🔥'/s);
    expect(clicks).toEqual([]);
    await peer.count('👍', 1);

    await owner.close();
    await expander.evaluate(button => {
      delete button.dataset.inert;
      delete button.dataset.clicked;
      button.removeAttribute('hidden');
    });
    await owner.open(true);
    await webExpect(expander).toHaveAttribute('data-clicked', 'trusted');
    await owner.choice('🔥').click();
    await peer.count('🔥', 1);
    await webExpect(peer.item('👍')).toHaveCount(0);
    await webExpect.poll(() => clicks).toEqual([ownerFire]);
    await webExpect(decoy.locator('[data-clicked]')).toHaveCount(0);
  });
}, 60_000);

test('DOM-MESSAGE-REACTION RG-0191 switches to the owner reaction in both contexts', async () => {
  const peerFire: ReactionAction = { control: 'item', emoji: '🔥', message: reactionText };
  const clicks: ReactionAction[] = [];
  await withReactionPair(async (role, action, ownerPage, peerPage) => {
    if (role !== 'peer' || action.control !== 'item' || action.emoji !== '🔥' || action.message !== reactionText) return;
    await Promise.all([renderReactionCounts(ownerPage, [['🔥', 2]]), renderReactionCounts(peerPage, [['🔥', 2]])]);
    clicks.push(action);
  }, async (ownerPage, peerPage, owner, peer) => {
    await renderReactionCounts(ownerPage, [['🔥', 1], ['👍', 1]]);
    await renderReactionCounts(peerPage, [['🔥', 1], ['👍', 1]]);
    for (const view of [owner, peer]) {
      await view.count('🔥', 1);
      await view.count('👍', 1);
    }
    await peer.item('🔥').click();
    for (const [page, view] of [[ownerPage, owner], [peerPage, peer]] as const) {
      await view.count('🔥', 2);
      await webExpect(view.item('👍')).toHaveCount(0);
      await reactions(page, neighborText).count('👍', 2);
    }
    await webExpect.poll(() => clicks).toEqual([peerFire]);
  });
}, 60_000);

test('the blocked call action rejects a delayed palette outside the call view', () => withPage(async page => {
  await page.setContent(`<div id="sender"><button class="js-tools-reactions conference-tools__link--disabled"
    onclick="setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<div class=reactions-panel-container>👍</div>'), 120)">Реакции</button></div>
    <div id="recipient"></div>`);
  expect(await observeCallReactionAttempt(page.locator('#sender'), page.locator('#recipient'), 'П2')).toEqual({paletteAppeared: true, recipientReactionAppeared: false});
}), 60_000);

test('an apparently disabled focusable control must not send a reaction on Enter', () => withPage(async page => {
  await page.setContent(`<div id="sender"><button class="js-tools-reactions conference-tools__link--disabled"
    onkeydown="if(event.key==='Enter') document.getElementById('recipient').innerHTML='<div data-testid=reaction-nameplate>П2</div>'">Реакции</button></div>
    <div id="recipient"></div>`);
  expect(await observeCallReactionAttempt(page.locator('#sender'), page.locator('#recipient'), 'П2')).toEqual({paletteAppeared: false, recipientReactionAppeared: true});
}), 60_000);

test('a hard-disabled native control is accepted without forcing its click handler', () => withPage(async page => {
  await page.setContent(`<div id="sender"><button class="js-tools-reactions" disabled
    onclick="document.body.insertAdjacentHTML('beforeend', '<div class=reactions-panel-container>👍</div>')">Реакции</button></div>
    <div id="recipient"></div>`);
  expect(await observeCallReactionAttempt(page.locator('#sender'), page.locator('#recipient'), 'П2')).toEqual({paletteAppeared: false, recipientReactionAppeared: false});
}), 60_000);

test('a visible pointer-disabled call control allows its ordinary trusted input attempt', () => withPage(async page => {
  await page.setContent(`<div id="sender" onclick="if (event.isTrusted) this.dataset.attempt='trusted'">
    <button class="js-tools-reactions conference-tools__link--disabled" aria-disabled="true" style="pointer-events:none">Реакции</button>
  </div><div id="recipient"></div>`);
  const sender = page.locator('#sender');
  expect(await observeCallReactionAttempt(sender, page.locator('#recipient'), 'П2')).toEqual({ paletteAppeared: false, recipientReactionAppeared: false });
  expect(await sender.getAttribute('data-attempt')).toBe('trusted');
}), 60_000);

test('a missing call reaction control fails until the visible control is restored', () => withPage(async page => {
  await withPage(async recipientPage => {
    await page.setContent(`<div id="sender">
      <button>Микрофон</button>
      <div id="control-slot" onclick="if(event.isTrusted) this.dataset.attempt='trusted'">
        <button class="js-tools-reactions conference-tools__link--disabled" aria-disabled="true"
          style="pointer-events:none">Реакции</button>
      </div>
      <template id="removed"></template>
    </div>`);
    await recipientPage.setContent('<div id="recipient" style="min-height:20px">Управление П1</div>');
    const sender = page.locator('#sender');
    const recipient = recipientPage.locator('#recipient');
    const control = sender.locator('.js-tools-reactions');
    const attempt = () => observeCallReactionAttempt(sender, recipient, 'П2');
    await page.bringToFront();
    await webExpect(control).toBeVisible();
    await control.evaluate(button => document.querySelector('template')!.content.append(button));
    await webExpect(sender.getByRole('button', { name: 'Микрофон' })).toBeVisible();
    await webExpect(control).toHaveCount(0);
    let failure: Error | undefined;
    try {
      await attempt();
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      failure = error;
    }
    expect(failure?.message).toContain('Ожидается одна видимая кнопка реакции в звонке');
    expect(await sender.locator('#control-slot').getAttribute('data-attempt')).toBeNull();

    await page.locator('#control-slot').evaluate(slot => slot.append(document.querySelector('template')!.content));
    await webExpect(control).toBeVisible();
    expect(await attempt()).toEqual({ paletteAppeared: false, recipientReactionAppeared: false });
    expect(await sender.locator('#control-slot').getAttribute('data-attempt')).toBe('trusted');
  });
}), 60_000);

async function prepareReactionPermissions(page: Page, name: string, disableInPeer: () => Promise<void>) {
  await page.context().exposeBinding('saveReactionPermissions', ({ page: actor }) => {
    expect(actor).toBe(page);
    return disableInPeer();
  });
  await page.setContent(`<div data-testid="chats-list">
    <button data-testid="chat-item" data-state="inactive"><span data-testid="chat-name">${name}</span></button>
  </div><div data-testid="chat-main" hidden>
    <textarea data-testid="chat-keyboard-input"></textarea><button class="js-info-panel-switch">Информация</button>
  </div><div data-testid="chat-info-panel" hidden>
    <div data-testid="chat-info-panel-room-info">${name}</div>
    <span>Вы создатель этой группы</span>
    <button data-testid="action-button-open-room-settings">Настройки</button>
  </div><div class="popup--group-settings" hidden>
    <input data-testid="create-group-name-input" value="${name}">
    <button data-testid="open-permissions">Разрешения</button>
    <fieldset data-testid="permission-options" hidden>
      <label data-testid="reaction-option"><input type="checkbox" checked><span>Реакции</span></label>
      <label><input type="checkbox" checked><span>Просмотр информации о совещании</span></label>
      <button data-testid="save-permissions">Сохранить</button>
      <button data-testid="cancel-permissions">Отменить</button>
    </fieldset>
  </div><template data-testid="removed-permission"></template>
  <script>
    const byTestId = name => document.querySelector('[data-testid="' + name + '"]');
    const form = document.querySelector('.popup--group-settings');
    const options = byTestId('permission-options');
    const reactionCheckbox = () => byTestId('reaction-option')?.querySelector('input');
    let disabled = false;
    byTestId('chat-item').onclick = event => {
      if (!event.isTrusted) return;
      event.currentTarget.dataset.state = 'active';
      byTestId('chat-main').hidden = false;
    };
    document.querySelector('.js-info-panel-switch').onclick = event => {
      if (event.isTrusted) byTestId('chat-info-panel').hidden = false;
    };
    byTestId('action-button-open-room-settings').onclick = event => {
      if (!event.isTrusted) return;
      const checkbox = reactionCheckbox();
      if (checkbox) checkbox.checked = !disabled;
      options.hidden = true;
      form.hidden = false;
    };
    byTestId('open-permissions').onclick = event => {
      if (event.isTrusted) options.hidden = false;
    };
    byTestId('cancel-permissions').onclick = event => {
      if (event.isTrusted) form.hidden = true;
    };
    byTestId('save-permissions').onclick = event => {
      if (!event.isTrusted) return;
      form.hidden = true;
      if (!event.currentTarget.dataset.inert && reactionCheckbox()?.checked === false) {
        disabled = true;
        window.saveReactionPermissions();
      }
    };
  </script>`);
}

test('the same message palette is visible before permission changes and disappears when disabled', () => withPage(ownerPage =>
  withPage(async peerPage => {
    expect(ownerPage.context()).not.toBe(peerPage.context());
    const peer = await prepareReactionView(peerPage);
    await renderReactionCounts(peerPage, [['🔥', 2]]);
    const history = peerPage.getByTestId('messages-list');
    const portal = peerPage.locator('#context-menu-wrapper');
    const reply = peer.menu.getByRole('button', { name: 'Ответить', exact: true });
    const expectMenuMessage = (text: string) => webExpect(portal).toHaveAttribute('data-message', text, { timeout: 400 });
    const expectNoPalette = () => webExpect(peer.palette).toBeHidden({ timeout: 400 });
    const group = 'TEST_Разрешения_реакций';
    let saves = 0;
    await prepareReactionPermissions(ownerPage, group, async () => {
      await peerPage.getByTestId('palette-slot').evaluate(slot => slot.replaceChildren());
      saves += 1;
    });

    await peer.count('🔥', 2);
    await peer.open();
    await expectMenuMessage(reactionText);
    await webExpect(reply).toBeVisible();
    await webExpect(peer.choice('👍')).toBeVisible();
    await peer.close();
    await webExpect(peer.menu).toBeHidden();
    await webExpect(history).toBeVisible();
    await webExpect(peer.msg).toBeVisible();
    await webExpect(history).toHaveAttribute('data-blank-click', 'trusted');
    expect(await history.getAttribute('data-escape')).toBeNull();
    await peer.open();
    await expectMenuMessage(reactionText);
    await webExpect(peer.choice('👍')).toBeVisible();
    await peer.close();

    const initialSettings = await groupPermissions(ownerPage, group);
    const cancel = initialSettings.form.getByRole('button', { name: 'Отменить', exact: true });
    const reactionOption = ownerPage.getByTestId('reaction-option');
    await webExpect(initialSettings.form.getByLabel('Реакции', { exact: true })).toBeChecked();
    await cancel.click();
    await webExpect(initialSettings.form).toBeHidden();
    await reactionOption.evaluate(label => {
      document.querySelector('template')!.content.append(label);
    });
    await webExpect(reactionOption).toHaveCount(0);
    const missingSettings = await groupPermissions(ownerPage, group);
    await webExpect(missingSettings.form).toBeVisible();
    await webExpect(missingSettings.form.getByLabel('Реакции', { exact: true })).toHaveCount(0);
    await webExpect(missingSettings.option).toBeChecked();
    await expect(setOption(missingSettings.form, 'Реакции', false)).rejects.toThrow('toBeEnabled');
    await webExpect(missingSettings.option).toBeChecked();
    await cancel.click();
    await webExpect(missingSettings.form).toBeHidden();
    await ownerPage.getByTestId('permission-options').evaluate(options => {
      options.prepend(document.querySelector('template')!.content);
    });

    let settings = await groupPermissions(ownerPage, group);
    const option = settings.form.getByLabel('Реакции', { exact: true });
    await webExpect(option).toBeChecked();
    const save = ownerPage.getByTestId('save-permissions');
    await save.evaluate(button => { button.dataset.inert = 'yes'; });
    await setOption(settings.form, 'Реакции', false);
    await webExpect(option).not.toBeChecked();
    await webExpect(settings.option).toBeChecked();
    await webExpect(settings.save).toBeVisible();
    await settings.save.click();
    await webExpect(settings.form).toBeHidden();
    await peer.open();
    await expectMenuMessage(reactionText);
    await webExpect(peer.choice('👍')).toBeVisible();
    await expect(expectNoPalette()).rejects.toThrow('toBeHidden');
    await peer.count('🔥', 2);
    expect(saves).toBe(0);
    await peer.close();

    settings = await groupPermissions(ownerPage, group);
    await webExpect(option).toBeChecked();
    await save.evaluate(button => { delete button.dataset.inert; });
    await setOption(settings.form, 'Реакции', false);
    await webExpect(option).not.toBeChecked();
    await webExpect(settings.option).toBeChecked();
    await webExpect(settings.save).toBeVisible();
    await settings.save.click();
    await webExpect(settings.form).toBeHidden();
    await webExpect.poll(() => saves).toBe(1);

    // Both rows share the same portal after permissions are saved.
    const neighbor = reactions(peerPage, neighborText);
    await neighbor.open();
    await expectMenuMessage(neighborText);
    await webExpect(reply).toBeVisible();
    await expectNoPalette();
    await peer.count('🔥', 2);
    await expect(expectMenuMessage(reactionText)).rejects.toThrow('toHaveAttribute');
    await neighbor.close();

    await peer.open();
    await expectMenuMessage(reactionText);
    await webExpect(reply).toBeVisible();
    await expectNoPalette();
    await peer.count('🔥', 2);
  })
), 60_000);

type StickerMutation = 'none' | 'swapped thumbnails' | 'swapped grid art' | 'inert click with both grids visible';
const packNames = ['MONSTER', 'PANDA'];

async function withStickerPacks(page: Page, mutation: StickerMutation, check: (packs: Awaited<ReturnType<typeof inspectNamedPacks>>) => Promise<void>) {
  const files = new Map([
    ['MONSTER-cover', '#f00'], ['MONSTER-1', '#f33'], ['MONSTER-2', '#f66'],
    ['PANDA-cover', '#00f'], ['PANDA-1', '#33f'], ['PANDA-2', '#66f'],
  ]);
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/api/v2/stickers') {
      return Response.json({ data: { stickers: packNames.map(name => ({
        name, mainTitlePic: '/art/' + name + '-cover',
        list: [{ smallPic: '/art/' + name + '-1' }, { smallPic: '/art/' + name + '-2' }],
      })) } });
    }
    const color = files.get(path.replace('/art/', ''));
    if (color) {
      return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="10" fill="' + color + '"/></svg>', {
        headers: { 'Content-Type': 'image/svg+xml' },
      });
    }
    return new Response(`<div class="root__aH6Fj">
      <ul data-testid="tabs"><li>Стикеры</li></ul><div id="grid"></div>
      <ul id="footer" style="display:flex;gap:20px"><li class="item__yxM1H">Недавние</li></ul>
    </div>`, { headers: { 'Content-Type': 'text/html; charset=UTF-8' } });
  } });
  const catalog = observeStickerCatalog(page);
  try {
    await page.goto(server.url.href);
    await page.evaluate(async ({ names, mutation }) => {
      await fetch('/api/v2/stickers');
      async function image(id: string) {
        const response = await fetch('/art/' + id);
        const element = document.createElement('img');
        element.src = URL.createObjectURL(await response.blob());
        await element.decode();
        return element;
      }
      const grid = document.getElementById('grid')!;
      const footer = document.getElementById('footer')!;
      for (const [index, name] of names.entries()) {
        const other = names[1 - index];
        const heading = document.createElement('div'), row = document.createElement('div'), cells = document.createElement('div');
        heading.textContent = name;
        heading.dataset.pack = row.dataset.pack = name;
        heading.hidden = row.hidden = index !== 0 && mutation !== 'inert click with both grids visible';
        const artwork = mutation === 'swapped grid art' ? other : name;
        for (const number of [1, 2]) {
          const button = document.createElement('button');
          button.append(await image(artwork + '-' + number));
          cells.append(button);
        }
        row.append(cells);
        grid.append(heading, row);
        const thumb = document.createElement('li');
        thumb.className = 'item__yxM1H' + (index === 0 ? ' active__DMDTY' : '');
        thumb.append(await image((mutation === 'swapped thumbnails' ? other : name) + '-cover'));
        thumb.onclick = () => {
          document.body.dataset.clicked = name;
          if (mutation !== 'inert click with both grids visible') {
            for (const element of grid.querySelectorAll<HTMLElement>('[data-pack]')) {
              element.hidden = element.dataset.pack !== name;
            }
          }
        };
        footer.append(thumb);
      }
    }, { names: packNames, mutation });
    const packs = await inspectNamedPacks(stickerPicker({ page } as PeerChat), catalog);
    expect(await page.locator('body').getAttribute('data-clicked')).toBeNull();
    await check(packs);
  } finally { catalog.dispose(); await server.stop(true); }
}

test('a named footer asset opens its matching first grid even with an icon-only recent control', () => withPage(async page => {
  await withStickerPacks(page, 'none', async packs => {
    expect(await packs.shown('MONSTER')).toBe(true);
    expect(await packs.selected('MONSTER')).toBe(true);
    await packs.choose('PANDA');
    expect(await packs.shown('PANDA')).toBe(true);
    await packs.choose('MONSTER');
    expect(await packs.shown('MONSTER')).toBe(true);
  });
}), 60_000);

for (const mutation of ['swapped thumbnails', 'swapped grid art', 'inert click with both grids visible'] as const) {
  test('sticker navigation rejects ' + mutation, () => withPage(async page => {
    await withStickerPacks(page, mutation, async packs => {
      await packs.choose('PANDA');
      expect(await packs.shown('PANDA')).toBe(false);
    });
  }), 60_000);
}

test('the document name comes from the confirmation description and preserves the formatted date', () => withPage(async page => {
  await page.setContent(`<div role="dialog"><h2>Документ создан</h2>
    <p>Документ "Документ_27.11.2026_09:10:45.docx" создан и может быть отправлен в чат "Документ_01.01.2020_00:00:00"</p>
  </div>`);
  expect(await confirmedAutoWordName(page.getByRole('dialog'))).toBe('Документ_27.11.2026_09:10:45');
}), 60_000);

import { expect, test } from 'bun:test';
import { chromium } from '@playwright/test';
import { openCard } from '../../tests/web-pc/fixtures/collaborative-documents/office-card';
import { removeDraftMessage } from '../../tests/web-pc/fixtures/shared-files/draft-messages';
import type { PeerChat } from '../../tests/web-pc/fixtures/chat';
import { reactions } from '../../tests/web-pc/fixtures/group-numbers/rendered-message-reactions';

// Markup/roles come from the captured stand client and failed-run accessibility trees.
// Catch choosing the submit as a mode, or deleting only for the sender.
test('office card submits the requested checkbox mode and still supports direct popups', async () => {
  const browser = await chromium.launch();
  try {
    for (const [edit, direct, checked] of [[false, false, false], [true, false, true], [true, true, false]] as const) {
      const page = await browser.newPage();
      page.setDefaultTimeout(1500);
      await page.setContent(`<div id="card"><div class="r7DocumentFragment__QFvcN"><span>owned.xlsx</span><button id="open">Открыть</button></div></div>
        <div class="popup--confirmation" hidden>Открытие документа
          <label><input type="checkbox" ${checked ? 'checked' : ''}>Только для чтения</label><button id="submit">Открыть</button></div>
        <script>
          const dialog=document.querySelector('.popup--confirmation');
          document.querySelector('#open').onclick=()=>${direct ? "window.open('about:blank#direct')" : 'dialog.hidden=false'};
          document.querySelector('#submit').onclick=()=>{window.open('about:blank#'+(dialog.querySelector('input').checked?'read':'edit'));dialog.hidden=true;};
        </script>`);
      const opened = await openCard(page, page.locator('#card'), 'owned.xlsx', edit);
      try {
        await opened.choose();
        expect(opened.editor().url()).toBe('about:blank#' + (direct ? 'direct' : edit ? 'edit' : 'read'));
      } finally { await opened.close(); }
    }
  } finally { await browser.close(); }
}, 15_000);

test('closing a reaction menu preserves the active chat when Escape also closes the room', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<div data-testid="messages-list" style="width:500px;height:300px;padding:40px">
      <div data-testid="message-bubble-wrapper"><span data-testid="message-bubble"><span data-testid="message-text">owned message</span></span></div></div>
      <div id="context-menu-wrapper" hidden><div data-testid="context-menu"><ul class="reactions__qOU86"><li><button>🔥</button></li></ul></div></div>
      <script>
        const menu=document.querySelector('#context-menu-wrapper'),history=document.querySelector('[data-testid=messages-list]');
        history.oncontextmenu=e=>{e.preventDefault();menu.hidden=false;};
        document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.hidden=true;history.hidden=true;}});
        document.addEventListener('click',e=>{if(!menu.contains(e.target))menu.hidden=true;});
      </script>`);
    const menu = reactions(page, 'owned message');
    await menu.open();
    await menu.close();
    expect(await menu.msg.isVisible()).toBe(true);
    expect(await menu.menu.isVisible()).toBe(false);
  } finally { await browser.close(); }
}, 15_000);

test('owned draft cleanup removes only its confirmed message for both participants', async () => {
  const browser = await chromium.launch();
  try {
    for (const checked of [false, true]) {
      const page = await browser.newPage();
      page.setDefaultTimeout(1500);
      await page.setContent(`<div data-testid="chat-item" data-state="active"></div><div data-testid="messages-list">
        <div id="old" data-testid="message-bubble-wrapper">old.xlsx</div>
        <div id="owned" class="outgoing__row" data-option="r7-document" data-testid="message-bubble-wrapper"><span data-testid="message-bubble">owned.xlsx</span></div></div>
        <div data-testid="context-menu" hidden><button>Удалить</button></div>
        <div data-testid="modal" hidden>Удалить это сообщение?<label><input type="checkbox" ${checked ? 'checked' : ''}>Удалить для всех</label><button>Да</button></div>
        <output id="recipient">owned.xlsx</output>
        <script>
          const menu=document.querySelector('[data-testid=context-menu]'),modal=document.querySelector('[data-testid=modal]');
          document.querySelector('#owned').oncontextmenu=e=>{e.preventDefault();menu.hidden=false;};
          menu.querySelector('button').onclick=()=>{menu.hidden=true;modal.hidden=false;};
          modal.querySelector('button').onclick=()=>{document.querySelector('#owned').remove();if(modal.querySelector('input').checked)document.querySelector('#recipient').textContent='';modal.hidden=true;};
        </script>`);
      const chat: PeerChat = { page, chat: page.getByTestId('chat-item'), history: page.getByTestId('messages-list'),
        input: page.getByTestId('chat-keyboard-input'), attachment: page.getByTestId('chat-keyboard-attachment-button'), chatUrl: page.url() };
      await removeDraftMessage(chat, 'owned', ['old'], { filename: 'owned.xlsx' });
      expect(await page.locator('#recipient').textContent()).toBe('');
      expect(await page.locator('#old').textContent()).toBe('old.xlsx');
    }
  } finally { await browser.close(); }
}, 15_000);

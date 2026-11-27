import { expect, test } from 'bun:test';
import { chromium } from '@playwright/test';
import { revealIncomingRow } from '../../tests/web-pc/fixtures/chat-map/reveal-incoming-row';

for (const requiredClicks of [1, 2]) test('receiving the exact confirmed message with ' + requiredClicks + ' down navigation steps', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<main data-testid="chat-main">
      <div data-testid="messages-list"><div id="old" data-testid="message-bubble-wrapper">same filename.docx</div></div>
      <button data-testid="chat-scroll-down-button" hidden>2</button>
    </main><script>
      const down=document.querySelector('button'); let clicks=0;
      setTimeout(()=>down.hidden=false, 100);
      down.onclick=()=>{
        clicks++;
        if(clicks<${requiredClicks}) { document.querySelector('[data-testid=messages-list]').innerHTML='<div id=last-read data-testid=message-bubble-wrapper>first unread position</div>'; return; }
        document.querySelector('[data-testid=messages-list]').innerHTML='<div id="confirmed-id" data-testid="message-bubble-wrapper">same filename.docx</div>';
        down.hidden=true;
      };
    </script>`);
    const history = page.getByTestId('messages-list');
    const exact = history.locator('[id="confirmed-id"]');
    const found = await revealIncomingRow(history, exact);
    expect(await found.isVisible()).toBe(true);
    expect(await found.getAttribute('id')).toBe('confirmed-id');
    expect(await page.getByTestId('chat-scroll-down-button').isVisible()).toBe(false);
  } finally { await browser.close(); }
}, 15_000);

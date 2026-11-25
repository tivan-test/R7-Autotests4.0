import { expect, type Browser, type Request, type Page, type TestInfo } from '@playwright/test';
import { withGroupForm,titleOf } from '../../../creation-options/group-creation';
import { withPair, participantName } from '../../../calls-and-stickers/call';
import { withTestCleanup } from '../../../chat';
import { groupTile, infoPanel } from '../../../conferences/group';

export async function loadedChats(page: Page) {
  await page.goto('/chats');
  const list = page.getByTestId('chats-list');
  await expect(list).toBeVisible();
  await expect.poll(() => list.getByTestId('chat-item').filter({visible:true}).count()).toBeGreaterThan(0);
}
export async function rapidGroup(browser: Browser, page: Page, testInfo: TestInfo,
  body: (f: { second: Page; name: string; readInventory(actor: Page): Promise<string[]>; doubleSubmit(): Promise<void> }) => Promise<void>) {
  const name = 'TEST_Двойное_'+crypto.randomUUID();
  const marker = 'TEST_'+crypto.randomUUID();
  await withPair(browser,page,async second => {
    for (const view of [page,second]) { await loadedChats(view); await expect(groupTile(view,name)).toHaveCount(0); }
    await withGroupForm(page,testInfo,async f => {
      await f.name.fill(name); await f.description.fill(marker); await f.members(); await f.select(participantName(2));
      let submitted = false;
      const createdIds = new Set<string>();
      async function readInventory(actor: Page) {
        const [reply] = await Promise.all([actor.waitForResponse(r => r.request().method()==='GET' &&
          /\/user\/history\/1\/?$/.test(new URL(r.url()).pathname)), loadedChats(actor)]);
        expect(reply.ok()).toBe(true);
        const rows: {room?:{name?:string;_id?:string};chatId?:string}[] = (await reply.json()).data?.list;
        if (!Array.isArray(rows)) throw Error('Сервер не вернул список чатов.');
        const ids=rows.filter(r=>r.room?.name===name).map(r=>String(r.room?._id ?? r.chatId ?? ''));
        for (const id of ids) expect(createdIds.has(id),'ID собственной группы из ответа создания').toBe(true);
        return ids;
      }
      await withTestCleanup({page,testInfo, cleanup: async () => {
        if (!submitted) return;
        const recovery = await page.context().newPage();
        try {
          await readInventory(recovery);
          await recovery.route(/\/room\/[^/?]+(?:\?.*)?$/,async route => {
            const req=route.request();
            if (req.method()==='DELETE' && !createdIds.has(decodeURIComponent(new URL(req.url()).pathname.split('/').pop()!))) {
              await route.abort('blockedbyclient'); return;
            }
            await route.continue();
          });
          const matches = groupTile(recovery,name);
          const initial = await matches.count();
          for (let remaining=initial; remaining>0; remaining--) {
            const [match] = await matches.all();
            await match.click();
            await expect(match).toHaveAttribute('data-state','active');
            await expect(titleOf(recovery)).toHaveText(name);
            const panel = await infoPanel(recovery,name);
            await expect(panel.getByText(marker,{exact:true})).toBeVisible();
            await expect(panel.getByText('Вы создатель этой группы',{exact:true})).toBeVisible();
            await panel.getByTestId('action-button-delete-room').click();
            const modal = recovery.getByTestId('modal').filter({visible:true});
            await expect(modal).toContainText('Вы действительно хотите удалить группу?');
            await modal.getByRole('button',{name:/^да$/i}).click();
            await expect(matches).toHaveCount(remaining-1);
          }
          await expect(matches).toHaveCount(0);
        } finally { await recovery.close(); }
      }}, () => body({ name,second,readInventory,async doubleSubmit() {
        await expect(f.create).toBeEnabled(); await f.create.scrollIntoViewIfNeeded();
        const p = await f.create.evaluate(node => {
          const rect = node.getBoundingClientRect(); const x = rect.x+rect.width/2, y = rect.y+rect.height/2;
          if (!node.contains(document.elementFromPoint(x,y))) throw Error('Кнопка создания перекрыта.');
          return {x,y};
        });
        const creates = new Set<Request>();
        const submittedHere = (request: Request) => {
          if (request.method()==='POST' && /\/room\/?$/.test(new URL(request.url()).pathname) &&
            request.postDataBuffer()?.includes(Buffer.from(name)) && request.postDataBuffer()?.includes(Buffer.from(marker))) creates.add(request);
        };
        page.on('request',submittedHere);
        submitted = true;
        try {
          await page.mouse.dblclick(p.x,p.y,{delay:30});
          await expect(f.form).toBeHidden();
          await expect.poll(() => creates.size).toBeGreaterThan(0);
          const completed = new Set<Request>();
          do {
            for (const req of creates) {
              const response = await req.response();
              if (response) {
                await response.finished();
                if (response.ok()) {
                  const room=(await response.json()).data?.room;
                  if (typeof room?._id!=='string' || room.name!==name) throw Error('Ответ создания не подтвердил свою группу.');
                  createdIds.add(room._id);
                }
              }
              completed.add(req);
            }
            await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          } while (completed.size !== creates.size);
          expect(createdIds.size).toBeGreaterThan(0);
        } finally { page.off('request',submittedHere); }
      }}));
    });
  });
}

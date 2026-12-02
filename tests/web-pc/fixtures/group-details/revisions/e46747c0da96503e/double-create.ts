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
  body: (f: { second: Page; name: string; responseIds(): string[]; readInventory(actor: Page): Promise<string[]>; doubleSubmit(): Promise<void> }) => Promise<void>) {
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
      }}, () => body({ name,second,responseIds:()=>[...createdIds].sort(),readInventory,async doubleSubmit() {
        await expect(f.create).toBeEnabled(); await f.create.scrollIntoViewIfNeeded();
        await page.bringToFront();
        const bounds=await f.create.boundingBox();
        if (!bounds) throw Error('Не видны границы кнопки создания группы.');
        const offsets=[.5,.15,.85,.32,.68,.05,.95];
        let hit:{x:number;y:number}|undefined;
        for (const y of offsets) {
          for (const x of offsets) {
            const at={x:bounds.x+bounds.width*x,y:bounds.y+bounds.height*y};
            await page.mouse.move(at.x,at.y);
            const exact=await f.create.evaluate(async(node,point)=>{
              await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
              return node.contains(document.elementFromPoint(point.x,point.y));
            },at);
            if (exact) {hit=at;break;}
          }
          if (hit) break;
        }
        if (!hit) throw Error('Все точки кнопки создания перекрыты после наведения.');
        const p=hit;
        const creates = new Set<Request>();
        const reached: {size:number;hasName:boolean;hasMarker:boolean}[]=[];
        const observed = await f.create.evaluateHandle(button => {
          const events: {trusted:boolean;onButton:boolean;kind:string}[]=[];
          const observer=new AbortController();
          for (const kind of ['pointerdown','pointerup','click','dblclick']) document.addEventListener(kind,event=>{
            if (events.length<12) events.push({trusted:event.isTrusted,onButton:event.composedPath().includes(button),kind});
          },{capture:true,passive:true,signal:observer.signal});
          return {events,observer};
        });
        const submittedHere = (request: Request) => {
          if (request.method()==='POST' && /\/room\/?$/.test(new URL(request.url()).pathname)) {
            const data=request.postDataBuffer(),hasName=!!data?.includes(Buffer.from(name)),hasMarker=!!data?.includes(Buffer.from(marker));
            reached.push({size:data?.length??0,hasName,hasMarker});
            if (hasName && hasMarker) creates.add(request);
          }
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
        } finally {
          const events=await observed.evaluate(trace=>{trace.observer.abort();return trace.events;});
          if (process.env.R7_W05_DIAG==='1') console.log('R7_W05_DIAG '+JSON.stringify({point:'double-create-input',state:{events,reached,visibleForm:await f.form.isVisible(),rendered:await groupTile(page,name).count(),responseIds:createdIds.size}}));
          await observed.dispose(); page.off('request',submittedHere);
        }
      }}));
    });
  });
}

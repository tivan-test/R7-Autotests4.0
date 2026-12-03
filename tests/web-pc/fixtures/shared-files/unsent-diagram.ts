import { expect, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { withFile } from './revisions/55cc9b5c2965f744/file';
import { activeRoom, cleanConfirmedMessages, observeDraftMessages, removeDraftMessage, returnToChat } from './draft-messages';
import { loadedHistory } from './loaded-history';

type File = Parameters<Parameters<typeof withFile>[4]>[0];
export async function withUnsentDiagram(page: Page, info: TestInfo, body: (file: File) => Promise<void>) {
  const transport = observeDraftMessages(page);
  await withFile(page,info,'diagram',undefined,async file => {
    const chat = file.chat;
    const before = await loadedHistory(chat);
    transport.start(await activeRoom(chat),file.filename);
    const cards = chat.history.getByTestId('message-bubble-wrapper').filter({has:page.getByText(file.filename,{exact:true})});
    const ids = () => cards.evaluateAll(rows => rows.map(row=>({
      id:row.id, type:row.getAttribute('data-option'), outgoing:/\boutgoing__/.test(row.className),
      settled:!row.querySelector('[data-testid="message-status-sending"],[data-testid="message-status-send-error"]'),
    })));
    const ordinary = async () => (await ids()).filter(row=>row.type==='file' && row.outgoing && !before.includes(row.id));
    await withTestCleanup({page,testInfo:info,cleanup:async()=>{
      await returnToChat(chat);
      const errors: unknown[] = [];
      const echoed = await cleanConfirmedMessages(transport.signals,async id=>{
        await expect.poll(async()=> (await ids()).some(row=>row.outgoing && row.settled && row.id===id),
          {timeout:3000,message:'Отрисовка подтверждённого сообщения '+id}).toBe(true);
        // The outer fixture independently removes confirmed r7-document cards.
        if ((await ordinary()).some(row=>row.id===id)) await removeDraftMessage(chat,id,before,{filename:file.filename});
      },errors);
      try {
        const visible = await ordinary();
        if (visible.some(row=>!row.settled)) await expect.poll(async()=> (await ordinary()).filter(row=>row.settled).length)
          .toBeGreaterThanOrEqual(visible.length);
        const other = (await ordinary()).filter(row=>row.settled && !echoed.has(row.id));
        // A fresh run-unique ordinary card can be recovered from UI when no transport send was observed.
        if (!transport.count() && other.length === 1) await removeDraftMessage(chat,other[0].id,before,{filename:file.filename});
        else if (other.length) errors.push(Error('Неоднозначные обычные карточки схемы: '+other.map(row=>row.id).join(', ')));
      } catch(error) { errors.push(error); }
      if (errors.length) throw new AggregateError(errors,errors.map(String).join(' | '));
    }},()=>body({...file,async assertUnsent(){
      await file.assertUnsent();
      expect((await ids()).filter(row=>!before.includes(row.id) && ['file','r7-document'].includes(row.type ?? ''))).toEqual([]);
      expect(transport.count()).toBe(0);
    }}));
  });
}

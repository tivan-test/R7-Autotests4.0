import { expect, type Locator, type Page, type Request, type TestInfo } from '@playwright/test';
import { applicationItem } from '../favorites-and-menu';
import { openPeerChat, withTestCleanup } from '../chat';
import { attachmentTray } from '../chat-dialogs/empty-draft';
import { diskFileIntent } from '../chat-events/disk-receipt';
import { collaborativeForm } from './revisions/55cc9b5c2965f744/file';
import { wordMime } from './generated-word';
import { removeConfirmedWord } from './confirmed-word-disk';
import { activeRoom, cleanConfirmedMessages, removeDraftMessage, returnToChat } from './draft-messages';
import { fileSends } from './file-sends';
import { loadedHistory } from './loaded-history';

type Capture = { number: number; requested: string; stage: 'заголовки HTTP' | 'тело JSON' | 'получен' | 'ошибка'; actual?: string; id?: string; intent?: ReturnType<typeof diskFileIntent>; actualReceipt?: ReturnType<typeof diskFileIntent> };
type AutoForm = { field: Locator; dialog: Locator; readonly preview: Locator;
  create(): Promise<void>; created(): Promise<void>; closeNotice(): Promise<void> };

export async function confirmedAutoWordName(dialog: Locator) {
  const name = (await dialog.innerText()).match(/Документ\s+["«]([^"»\n]+)["»]\s+создан/u)?.[1];
  if (!name) throw Error('В подтверждении не указано присвоенное имя документа.');
  return name.replace(/\.docx$/i, '');
}

async function within<T>(promise: Promise<T>, deadline: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject)=>{ timer=setTimeout(()=>reject(Error(message)),Math.max(0,deadline-Date.now())); }),
    ]);
  } finally { clearTimeout(timer); }
}

export async function withAutomaticWord(page: Page, info: TestInfo, body: (form: AutoForm) => Promise<void>) {
  const messages = fileSends(page);
  const app = await applicationItem(page,'Диск');
  const [disk] = await Promise.all([page.waitForEvent('popup'),app.click()]);
  try {
    await expect(disk.getByRole('banner').getByRole('combobox')).toBeEditable();
    const chat = await openPeerChat(page), room = await activeRoom(chat), before = await loadedHistory(chat);
    const { dialog,field } = await collaborativeForm(chat,'autoDoc');
    const origin = new URL(chat.chatUrl).origin;
    const records: Capture[] = [];
    const validation: unknown[] = [];
    const pending: Promise<void>[] = [];
    let acceptingReplies = true;
    let stopObserving = () => {};
    const preview = attachmentTray(chat).getByRole('listitem');
    // Техдолг: .title__xW4Q0; проверен: уникален и работает; заголовок ChatAttachmentItem.
    const previewTitle = preview.locator('.title__xW4Q0');
    let ownPreviewTitle: string | undefined;
    async function readOwnPreviewTitle() {
      await expect(preview).toHaveCount(1);
      // Техдолг: .text__nH7Rd; проверен: уникален и работает; MIME-категория текстового документа в R7FileTypeIcon.
      await expect(preview.locator('.text__nH7Rd')).toBeVisible();
      await expect(previewTitle).toBeVisible();
      return (await previewTitle.innerText()).trim();
    }
    const form: AutoForm = { field, dialog, preview,
      async create() {
        await expect(field).toHaveValue('');
        await expect(preview).toHaveCount(0);
        expect(await activeRoom(chat)).toBe(room);
        function observe(req: Request) {
          const url = new URL(req.url());
          if (req.method() !== 'POST' || req.frame() !== page.mainFrame() || url.origin !== origin ||
              url.pathname.replace(/\/$/,'') !== '/api/document/create') return;
          let payload;
          try { payload=req.postDataJSON(); } catch { return; }
          if (payload?.type !== 'TEXT_DOCUMENT' || payload.chatId !== room) return;
          const record: Capture = {number:records.length+1,stage:'заголовки HTTP',requested: typeof payload.name === 'string' ? payload.name : ''};
          records.push(record);
          try { record.intent=diskFileIntent(info,record.requested || '(пустое имя в запросе)'); } catch(error) { validation.push(error); }
          pending.push((async () => {
            const deadline=Date.now()+10_000;
            const response=await within(req.response(),deadline,'Тайм-аут заголовков ответа POST');
            if (!acceptingReplies) return;
            if (!response?.ok()) throw Error('Служба документов не подтвердила создание в выбранном чате.');
            record.stage='тело JSON';
            const json=await within(response.json(),deadline,'Тайм-аут тела JSON ответа POST');
            if (!acceptingReplies) return;
            const data=json.data ?? json;
            const valid = typeof data.id === 'string' ? /^[\w-]+$/.test(data.id) :
              typeof data.id === 'number' && Number.isSafeInteger(data.id) && data.id >= 0;
            if (valid) record.id=String(data.id);
            if (typeof data.name === 'string' && data.name.trim().length) record.actual=data.name;
            if (record.id && record.actual) {
              // Actual Disk name and ID are retained even when either authored name assertion fails.
              record.actualReceipt=diskFileIntent(info,record.actual);
              record.actualReceipt.created(record.id);
            }
            if (record.id) record.intent?.created(record.id);
            if (!record.id || !record.actual) throw Error('Ответ не содержит ID или фактического имени своего документа.');
            record.stage='получен';
          })().catch(error=>{
            if (acceptingReplies) validation.push(Error('POST '+record.number+' ('+record.stage+'): '+String(error)));
          }));
        }
        page.on('request',observe);
        stopObserving=()=>{ page.off('request',observe); };
        await dialog.getByRole('button',{name:/^создать$/i}).click();
        await expect.poll(()=>records.length,{timeout:15_000,message:'Создание DOCX в службе документов текущего чата'}).toBeGreaterThan(0);
        await within(Promise.all(pending),Date.now()+6000,'Служба документов не завершила подтверждение POST за 6 секунд.');
        expect(records,'Одно подтверждение создания для одного нажатия').toHaveLength(1);
        if (validation.length) throw new AggregateError(validation,'Ошибка сохранения привязки документа');
      },
      async created(){ await expect(dialog.getByText('Документ создан',{exact:true})).toBeVisible(); },
      async closeNotice() {
        await dialog.getByRole('button', { name: /^закрыть$/i }).click();
        await expect(dialog).toBeHidden();
        ownPreviewTitle = await readOwnPreviewTitle();
      },
    };
    await withTestCleanup({page,testInfo:info,cleanup:async()=>{
      stopObserving();
      const responseDeadline=Date.now()+2200;
      const errors: unknown[]=[];
      const attempt=async(fn:()=>Promise<void>)=>{try{await fn();}catch(error){errors.push(error);}};
      await attempt(async()=>{
        if(await dialog.isVisible()) await dialog.getByRole('button',{name:/^закрыть$|^отменить$/i})
          .filter({visible:true}).click({timeout:2000});
      });
      async function cleanKnown(record: Capture) {
        const id=record.id!, actual=record.actual!;
        await attempt(async()=>{
          await returnToChat(chat);
          expect(await activeRoom(chat)).toBe(room);
          if (await preview.count()) {
            if (records.length !== 1) throw Error('Неоднозначные запросы создания: вложение черновика сохранено для сверки.');
            const title = await readOwnPreviewTitle();
            if (ownPreviewTitle !== undefined) expect(title).toBe(ownPreviewTitle);
            await preview.getByRole('button').click();
          }
          await expect(preview).toHaveCount(0);
        });
        await attempt(async()=>{
          await returnToChat(chat);
          expect(await activeRoom(chat)).toBe(room);
          await cleanConfirmedMessages(()=>messages(id).filter(signal=>signal.roomID===room),
            serverId=>removeDraftMessage(chat,serverId,before,{filename:actual}),errors);
        });
        await attempt(async()=>{
          await removeConfirmedWord(disk,{id,filename:actual,mime:wordMime});
          record.actualReceipt?.removed();record.intent?.removed();
        });
      }
      const confirmed = () => records.filter(record => record.id && record.actual);
      async function waitForReplies() {
        try { await within(Promise.all(pending),responseDeadline,'Истёк бюджет ожидания ответа в очистке'); }
        catch { /* Incomplete responses are described individually below. */ }
      }
      if (!confirmed().length) await waitForReplies();
      const candidates = confirmed();
      const selected = candidates.length === 1 ? candidates[0] : undefined;
      if (selected) await cleanKnown(selected);
      if (records.some(record => !record.id || !record.actual)) await waitForReplies();
      acceptingReplies = false;
      // Later confirmations retain their receipts without expanding the selected deletion.
      const retained = confirmed().filter(record => record !== selected);
      if (retained.length) {
        errors.push(Error('Неоднозначные ответы создания DOCX, сохранены для сверки: '+
          JSON.stringify(retained.map(({number,requested,actual,id})=>({number,requested,actual,id})))));
      }
      for(const record of records) {
        if(!record.id || !record.actual) errors.push(Error('Не подтверждён ответ POST '+record.number+' ('+record.stage+'): '+
          JSON.stringify({requested:record.requested,actual:record.actual,id:record.id})));
      }
      errors.push(...validation);
      if(errors.length)throw new AggregateError(errors,errors.map(String).join(' | '));
    }},()=>body(form));
  } finally { await disk.close(); }
}

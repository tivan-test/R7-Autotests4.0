import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { participantName } from '../calls-and-stickers/call';
import { infoPanel } from '../conferences/group';
import { withGroupForm, closeOptionalInvite, titleOf } from './group-creation';
import { observeRoomRemoval } from './owned-room-removal';

export async function withGeneratedRoom(page:Page,testInfo:TestInfo,invited:string,
  body:(form:Parameters<Parameters<typeof withGroupForm>[2]>[0],submit:(button:Locator)=>Promise<void>)=>Promise<void>) {
  const marker='TEST_Проверка_'+crypto.randomUUID();
  const removal=observeRoomRemoval(page);
  removal.select(marker);
  try {
    await withGroupForm(page,testInfo,async form=>{
      await form.name.fill('');
      await form.description.fill(marker);
      let submitted=false;
      await withTestCleanup({page,testInfo,cleanup:async()=>{
        if(!submitted) return;
        await closeOptionalInvite(page);
        await expect(form.form).toBeHidden();
        const title=titleOf(page);
        await expect(title).toBeVisible();
        const actual=(await title.innerText()).trim();
        expect(actual.length).toBeGreaterThan(0);
        let info=await infoPanel(page,actual);
        await expect(info.getByText(marker,{exact:true})).toBeVisible();
        await expect(info.getByText('Вы создатель этой группы',{exact:true})).toBeVisible();
        await info.getByTestId('action-button-open-room-members').click();
        const names=page.getByTestId('info-panel-details').getByTestId('participant-title');
        await expect.poll(()=>names.allInnerTexts().then(values=>values.map(n=>n.replace(/\(я\)/gi,'').trim()).sort())).toEqual([participantName(1),invited].sort());
        await page.reload();
        await expect(titleOf(page)).toHaveText(actual,{useInnerText:true});
        info=await infoPanel(page,actual);
        await expect(info.getByText(marker,{exact:true})).toBeVisible();
        await removal.confirmCurrentRoom();
        await info.getByTestId('action-button-delete-room').click();
        const dialog=page.getByTestId('modal').filter({hasText:'Вы действительно хотите удалить группу?'});
        await dialog.getByRole('button',{name:/^да$/i}).click();
        await expect(dialog).toBeHidden();
        await removal.verify();
      }},()=>body(form,async button=>{submitted=true;await button.click();await expect(form.form).toBeHidden();}));
    });
  } finally {removal.stop();}
}

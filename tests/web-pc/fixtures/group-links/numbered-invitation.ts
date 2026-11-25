import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';
import { participantName, withPair } from '../calls-and-stickers/call';
import { groupTile,infoPanel,openGroup } from '../conferences/group';
import { withCreatedGroup } from '../creation-options/group-creation';
import { invitationDetails } from '../group-invitations/invited-group';

export async function numberedInvitation(browser: Browser,page: Page,testInfo: TestInfo,
  body: (f:{invite:ReturnType<typeof invitationDetails>; openOwnerPanel():ReturnType<typeof infoPanel>})=>Promise<void>) {
  const peerName=participantName(2);
  await withPair(browser,page,async peer=>withCreatedGroup(page,testInfo,false,[peerName],async(f,name,submit)=>{
    await f.next.click();
    for(const label of ['Внешняя ссылка','Добавочный номер']){
      const input=f.form.getByLabel(label,{exact:true});
      if (!(await input.isChecked())) await f.form.getByText(label,{exact:true}).click();
      await expect(input).toBeChecked();
    }
    // Техдолг: .select__text; проверен: уникален и работает; точная подпись SelectComponent текущего срока.
    const duration=f.duration.locator('.select__text');
    if (!/^без срока$/i.test((await duration.innerText()).trim())) {
      await f.duration.click(); await f.menu.getByText(/^без срока$/i).click();
    }
    await expect(duration).toHaveText(/^без срока$/i);
    await f.next.click(); await f.next.click(); await f.select(peerName); await submit(f.create);
    const invite=invitationDetails(page);
    await expect(invite.modal).toBeVisible(); await expect(groupTile(peer,name)).toBeVisible();
    await body({invite,async openOwnerPanel(){
      await page.goto('/chats'); await openGroup(page,name); return infoPanel(page,name);
    }});
  }));
}

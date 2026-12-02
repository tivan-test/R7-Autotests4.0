import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test';
import { withPair,participantName } from '../../../calls-and-stickers/call';
import { groupTile,infoPanel,openGroup,thirdName } from '../../../conferences/group';
import { withThree } from '../../../group-permissions/group-access';
import { withGroupForm,closeOptionalInvite } from '../../../creation-options/group-creation';
import { withTestCleanup } from '../../../chat';
import { advanceToParticipants } from '../../../creation-options/group-members-step';
import { controls,crown } from '../../../member-selection/participant-controls';

type Form = Parameters<Parameters<typeof withGroupForm>[2]>[0];
export async function withMembers(page: Page,testInfo: TestInfo,browser: Browser|undefined,roles: 1|2|3,
  body: (f:Form,ui:ReturnType<typeof controls>) => Promise<void>) {
  const run = () => withGroupForm(page,testInfo,async f => {
    await f.name.fill('TEST_Один'); await advanceToParticipants(f);
    const ui = controls(page,f.form);
    await expect(ui.chips).toHaveCount(0);
    await body(f,ui);
  });
  if (roles === 1) return run();
  if (!browser) throw Error('Нужны отдельные контексты участников.');
  if (roles === 2) return withPair(browser,page,run);
  return withThree(browser,page,run);
}
export const missing = 'TEST_НетТакогоКонтакта';
export async function openPhone(ui:ReturnType<typeof controls>) {
  await ui.addPhone.click(); await expect(ui.phoneForm).toBeVisible();
  await expect(ui.phone).toHaveValue(''); await expect(ui.displayName).toHaveValue('');
}
export async function closePhone(ui:ReturnType<typeof controls>) {
  await ui.phoneForm.getByRole('button',{name:/^отменить$/i}).click(); await expect(ui.phoneForm).toBeHidden();
}
export async function withRoleGroup(page: Page,browser: Browser,testInfo: TestInfo,excludeThird: boolean,
  body: (state:{f:Form;name:string;second:Page;third:Page;submit():Promise<void>}) => Promise<void>) {
  await withThree(browser,page,async(second,third) => {
    const p2 = participantName(2), p3 = thirdName();
    expect(new Set([participantName(1),p2,p3]).size).toBe(3);
    const name='TEST_Роли_'+crypto.randomUUID(), marker='TEST_Принадлежность_'+crypto.randomUUID();
    await expect(groupTile(page,name)).toHaveCount(0);
    await withGroupForm(page,testInfo,async f => {
      await f.name.fill(name); await f.description.fill(marker);
      await advanceToParticipants(f); await f.select(p2); await f.select(p3);
      const ui = controls(page,f.form); await ui.selection([p2,p3]);
      if (excludeThird) { await f.nameRow(p3).click(); await ui.selection([p2]); }
      else {
        await expect(crown(f.nameRow(p3))).toHaveAttribute('data-state','default');
        await f.search.fill(p2); await crown(f.nameRow(p2)).click();
        await expect(crown(f.nameRow(p2))).toHaveAttribute('data-state','selected');
        await f.search.fill(p3); await expect(crown(f.nameRow(p3))).toHaveAttribute('data-state','default');
        await ui.selection([p2,p3]);
      }
      let attempted=false, createdId='';
      await withTestCleanup({page,testInfo,cleanup:async () => {
        if (!attempted) return;
        const recovery=await page.context().newPage();
        try {
          await recovery.goto('/chats'); await openGroup(recovery,name);
          const info=await infoPanel(recovery,name);
          await expect(info.getByText(marker,{exact:true})).toBeVisible();
          await expect(info.getByText('Вы создатель этой группы',{exact:true})).toBeVisible();
          if (!createdId) throw Error('Ответ создания не подтвердил ID собственной группы.');
          await recovery.route(/\/room\/[^/?]+(?:\?.*)?$/,async route => {
            if (route.request().method()==='DELETE' && decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!)!==createdId) {
              await route.abort('blockedbyclient'); return;
            }
            await route.continue();
          });
          await info.getByTestId('action-button-delete-room').click();
          const modal=recovery.getByTestId('modal').filter({visible:true});
          await expect(modal).toContainText('Вы действительно хотите удалить группу?');
          await modal.getByRole('button',{name:/^да$/i}).click(); await expect(groupTile(recovery,name)).toHaveCount(0);
        } finally { await recovery.close(); }
      }}, () => body({f,name,second,third,async submit() {
        attempted=true;
        const [response]=await Promise.all([page.waitForResponse(reply => {
          const req=reply.request(),data=req.postDataBuffer();
          return req.method()==='POST' && /\/room\/?$/.test(new URL(reply.url()).pathname) &&
            !!data?.includes(Buffer.from(name)) && !!data?.includes(Buffer.from(marker));
        }), f.create.click()]);
        expect(response.ok()).toBe(true);
        const room=(await response.json()).data?.room;
        if (typeof room?._id!=='string' || !room._id || room.name!==name) throw Error('Новое имя и идентификатор группы не подтверждены сервером.');
        createdId=room._id; await expect(f.form).toBeHidden();
        if (excludeThird) await closeOptionalInvite(page);
      }}));
    });
  });
}
export function roleIcon(row: Locator) {
  return row.getByTestId('role-icon').and(row.page().locator('[data-state="admin"]'));
}

import { expect, type Page, type TestInfo } from '@playwright/test';
import { withGroupForm } from '../creation-options/group-creation';
import { setOption } from '../conferences/group';

export const labels = { safe:'Безопасный чат', mobile:'Доступ только для мобильных клиентов', mail:'Подтверждение электронной почты',
  requests:'Доступ к группе по заявкам', guest:'Просмотр чата гостевыми пользователями', chat:'Реакции', call:'Реакции в звонке',
  hands:'Индикация поднятых рук для всех', external:'Внешняя ссылка', hide:'Скрыть участников без видео и аудио' } as const;
export async function withOptions(page: Page, testInfo: TestInfo, opts: { permissions?:boolean; moderated?:boolean; link?:boolean },
  body: (f: Awaited<ReturnType<typeof controls>>) => Promise<void>) {
  await withGroupForm(page,testInfo, async w => {
    await w.name.fill('TEST_Звонок_'+crypto.randomUUID());
    await w.next.click();
    if (opts.moderated) await w.chooseType('Звонок с модерацией');
    if (opts.link !== undefined) await setOption(w.form, labels.external,opts.link);
    const f=await controls(w);
    if (opts.permissions) await f.permissions();
    await body(f);
  });
}
type Form = Parameters<Parameters<typeof withGroupForm>[2]>[0];
async function controls(w: Form) {
  const toggle = (key:keyof typeof labels) => w.form.getByLabel(labels[key],{exact:true});
  const set = (key:keyof typeof labels, value:boolean) => setOption(w.form,labels[key],value);
  const radio = (name:string) => {
    // Техдолг: .component-ui__radio; проверен: уникален и работает; TypeCallElements, выбранный режим звонка.
    return w.form.locator('.component-ui__radio').filter({hasText:name}).getByRole('radio');
  };
  return { ...w,toggle,set,radio, async permissions() {
    await w.next.click(); await expect(w.form.getByText('Разрешения',{exact:true})).toBeVisible();
  }, async backFromMembers() {
    await w.next.click(); await expect(w.search).toBeVisible(); await w.back.click();
    await expect(w.form.getByText('Разрешения',{exact:true})).toBeVisible();
  } };
}

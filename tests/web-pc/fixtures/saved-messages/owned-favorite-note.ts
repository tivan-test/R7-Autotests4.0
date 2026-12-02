import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { withTestCleanup } from '../chat';
import { visiblePayload } from '../channels/visible-message-payload';
import { observeOwnSends } from '../chat-map/confirmed-message';
import { noteDeleteModal } from './favorites';
export { favoriteInformation, clearWarning } from './favorites';

export async function openReadyFavorites(page:Page) {
  await page.goto('/chats');
  await page.getByTestId('header-profile-avatar').click();
  // Техдолг: .user-profile; проверен: уникален и работает; меню открытия Избранного.
  await page.locator('.user-profile').getByText('Перейти в избранное',{exact:true}).click();
  const main=page.getByTestId('chat-main');
  await expect(main.getByRole('heading',{name:'Избранное',exact:true})).toBeVisible();
  await expect(main.getByTestId('chat-keyboard-input')).toHaveAttribute('contenteditable','true');
  return main;
}

type Note = {row:Locator;content:Locator;openMenu():Promise<void>;option(name:string):Locator;assertText():Promise<void>};

export async function withFavoriteNote(page:Page,testInfo:TestInfo,
  body:(f:{text:string;note:Note;remove:Locator;removed():void})=>Promise<void>) {
  const send = observeOwnSends(page);
  const main = await openReadyFavorites(page);
  const editor=main.getByTestId('chat-keyboard-input');
  await expect(editor).toHaveText('');
  const history=main.getByTestId('messages-list');
  const text='TEST_Удаление_'+crypto.randomUUID();
  const remove=noteDeleteModal(page);
  const menu=page.getByTestId('context-menu').filter({visible:true});
  const ids=new Set<string>();
  let removed=false;
  function noteFor(id:string): Note {
    const escaped=id.replace(/^([0-9])/,(_,digit:string)=>'\\3'+digit+' ');
    // Техдолг: #VALUE; проверен: уникален и работает; серверный ID обёртки сообщения текущего прогона.
    const row=history.getByTestId('message-bubble-wrapper').and(page.locator(`#${escaped}`));
    const content=row.getByTestId('message-text');
    return {row,content,async assertText(){await expect.poll(()=>visiblePayload(content,text)).toBe(true);},
      async openMenu(){await row.getByTestId('message-bubble').click({button:'right'});await expect(menu).toBeVisible();},
      option:name=>menu.getByText(name,{exact:true})};
  }
  await withTestCleanup({page,testInfo,cleanup:async()=>{
    if (!ids.size || removed) return;
    await openReadyFavorites(page);
    for(const id of ids) {
      const note=noteFor(id);await note.assertText();
      await note.openMenu();await note.option('Удалить').click();
      await remove.getByRole('button',{name:/^да$/i}).click();
      await expect(note.row).toHaveCount(0);
    }
  }},async()=>{
    await editor.fill(text);
    await send(()=>editor.press('Enter'),id=>ids.add(id));
    expect(ids.size).toBe(1);
    const note=noteFor([...ids][0]);await note.assertText();
    await body({text,note,remove,removed(){removed=true;}});
  });
}

import { expect, type Page, type Response } from '@playwright/test';

// RoomDtoSchema exposes the ID and the unique description of this test's room.
export function observeRoomRemoval(page: Page) {
  let marker = '';
  const checked = new Set<string>(), removed = new Set<string>();
  const reads: Promise<void>[] = [];
  function record(response: Response) {
    if (!marker || !response.ok()) return;
    const path=new URL(response.url()).pathname;
    if (response.request().method()==='POST' && /\/room\/?$/.test(path) && (response.request().postData()??'').includes(marker)) {
      reads.push(response.json().then(reply=>{
        const room=reply?.data?.room;
        if(typeof room?._id==='string' && /^[\w-]+$/.test(room._id) && room.description===marker) checked.add(room._id);
      }).catch(()=>{}));
      return;
    }
    const match = path.match(/\/room\/([\w-]+)\/?$/);
    if (!match) return;
    const id = match[1];
    if (response.request().method() === 'DELETE') {
      removed.add(id);
    } else if (response.request().method() === 'GET') {
      reads.push(response.json().then(reply => {
        const room = reply?.data?.room ?? reply?.data ?? reply;
        if (room?._id === id && room?.description === marker) checked.add(id);
      }).catch(() => {}));
    }
  }
  page.on('response',record);
  return {
    select(description: string) {
      if (!/^TEST_Проверка_[0-9a-f-]{36}$/.test(description)) throw Error('Отсутствует собственная метка группы.');
      marker = description;
    },
    async confirmCurrentRoom() {
      await expect.poll(async () => {
        await Promise.all(reads);
        return checked.size;
      },{message:'Точный ID текущей группы подтверждён чтением её уникального описания.'}).toBe(1);
    },
    async verify() {
      await expect.poll(async () => {
        await Promise.all(reads);
        return checked.size === 1 && removed.has([...checked][0]);
      }, { message: 'Ожидается успешное удаление ровно той группы, чей ID и уникальное описание подтверждены чтением.' }).toBe(true);
    },
    stop() { page.off('response',record); },
  };
}

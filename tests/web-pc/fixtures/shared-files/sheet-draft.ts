import { expect, type TestInfo } from '@playwright/test';
import { withTestCleanup, type PeerChat } from '../chat';
import { activeRoom, cleanConfirmedMessages, observeDraftMessages, removeDraftMessage, returnToChat } from './draft-messages';
import { loadedHistory } from './loaded-history';

export async function withSheetDraft(chat: PeerChat, info: TestInfo, sends: ReturnType<typeof observeDraftMessages>,
  body: (target: {arm(): void; last?: string}) => Promise<void>) {
  const before = await loadedHistory(chat), room = await activeRoom(chat);
  const text = 'TEST_Черновик';
  await withTestCleanup({page:chat.page,testInfo:info,cleanup:async()=>{
    const failures: unknown[]=[];
    const attempt=async(action:()=>Promise<void>)=>{ try { await action(); } catch(error){ failures.push(error); } };
    await attempt(async()=>{
      await returnToChat(chat);
      expect(await activeRoom(chat)).toBe(room);
      if ((await chat.input.innerText()).trim() === text) await chat.input.fill('');
    });
    await attempt(async()=>{
      await returnToChat(chat);
      expect(await activeRoom(chat)).toBe(room);
      await cleanConfirmedMessages(sends.signals,id=>removeDraftMessage(chat,id,before,{text}),failures);
    });
    if(failures.length) throw new AggregateError(failures,failures.map(String).join(' | '));
  }}, async()=>{
    await chat.input.fill(text);
    await body({arm:()=>sends.start(room),last:before.at(-1)});
  });
}

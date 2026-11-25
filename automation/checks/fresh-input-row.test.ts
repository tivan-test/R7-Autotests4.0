import { expect, test } from 'bun:test';
import { CampaignJuxt } from '../campaign/juxt';
import { readCurrentSnapshot, SNAPSHOT_ROOT } from '../runner/backup';
import { DOC, type ReadTool, type Row } from '../runner/juxt';

const baseline = (await readCurrentSnapshot(SNAPSHOT_ROOT)).input;
const source = baseline.rows.slice(0,4);
function fixture(modify: (page: Record<string,unknown>) => void = () => {}) {
  const table = { ...baseline, rows:structuredClone(source) };
  const data = structuredClone(source);
  const calls: {offset:number;limit:number}[] = [];
  const client = new CampaignJuxt('fixture');
  client.call = async <T>(tool: ReadTool,args:Record<string,unknown>) => {
    if (tool === 'datatable_get_schema') return table.schema as T;
    const offset = Number(args.offset), limit = Number(args.limit);
    calls.push({offset,limit});
    const page = {documentId:DOC.input,offset,limit,total:data.length,hasMore:offset+limit<data.length,
      rows:structuredClone(data.slice(offset,offset+limit))};
    if (limit === 1) modify(page);
    return page as T;
  };
  return {table,data,calls,client};
}

test('two owner checks read the requested position twice and observe changes to its data', async () => {
  const f = fixture();
  const uuid = f.data[2].id;
  expect(await f.client.readRow(f.table,uuid)).toEqual(f.data[2]);
  f.data[2].data = {status:'changed on server'};
  expect((await f.client.readRow(f.table,uuid)).data).toEqual({status:'changed on server'});
  expect(f.calls).toEqual([{offset:2,limit:1},{offset:2,limit:1}]);
});

test('reorder uses a complete fresh fallback, then uses the updated UUID position', async () => {
  const f = fixture(), uuid = f.data[1].id;
  [f.data[1],f.data[3]] = [f.data[3],f.data[1]];
  expect((await f.client.readRow(f.table,uuid)).id).toBe(uuid);
  expect((await f.client.readRow(f.table,uuid)).id).toBe(uuid);
  expect(f.calls).toEqual([{offset:1,limit:1},{offset:0,limit:100},{offset:3,limit:1}]);
});

test('an empty page and a missing baseline hint trigger full fresh reads and preserve missing-row semantics', async () => {
  const f = fixture(page=>{page.rows=[];});
  const uuid = f.data[1].id;
  expect((await f.client.readRow(f.table,uuid)).id).toBe(uuid);
  const unknown = crypto.randomUUID();
  await expect(f.client.readRow(f.table,unknown)).rejects.toThrow(/отсутствует/);
  expect(f.calls).toEqual([{offset:1,limit:1},{offset:0,limit:100},{offset:0,limit:100}]);
});

test('metadata mismatches, bad row IDs or malformed row data never confirm a row', async () => {
  for (const alter of [
    (p:Record<string,unknown>)=>{p.documentId=DOC.webPc;},
    (p:Record<string,unknown>)=>{p.offset=3;},
    (p:Record<string,unknown>)=>{p.limit=2;},
    (p:Record<string,unknown>)=>{p.hasMore=false;},
    (p:Record<string,unknown>)=>{p.total=2;p.hasMore=true;},
    (p:Record<string,unknown>)=>{(p.rows as Row[])[0].id='invalid';},
    (p:Record<string,unknown>)=>{(p.rows as Row[])[0].data=[] as unknown as Row['data'];},
  ]) {
    const f = fixture(alter);
    await expect(f.client.readRow(f.table,f.data[1].id)).rejects.toThrow(/страниц/);
    expect(f.calls).toEqual([{offset:1,limit:1}]);
  }
});

test('legacy metadata fallback and a full audit keep complete pagination and reject duplicate UUIDs', async () => {
  const f = fixture(p=>{delete p.documentId;});
  expect((await f.client.readRow(f.table,f.data[1].id)).id).toBe(f.data[1].id);
  expect(f.calls).toEqual([{offset:1,limit:1},{offset:0,limit:100}]);
  f.data[2].id=f.data[0].id;
  await expect(f.client.readTable(f.table)).rejects.toThrow(/повтор UUID/);
});

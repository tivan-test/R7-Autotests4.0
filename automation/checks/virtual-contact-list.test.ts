import { expect, test } from 'bun:test';
import { chromium, firefox, webkit, type Page } from '@playwright/test';
import { expectNoMatchingContacts, revealUnfilteredContact } from '../../tests/web-pc/fixtures/selected-members/reveal-contact';

async function fixture(page: Page, missing = false) {
  await page.setContent(`<div data-testid="contact-list-item">Target</div>
    <section id="wizard"><input id="search"><button id="clear">Clear</button>
    <div data-testid="contact-list" style="height:64px;width:320px;overflow:auto;position:relative">
      <div id="space" style="position:relative;height:560px"></div></div><p id="empty" hidden>Контакты не найдены</p></section>
    <script>(()=>{
      const scroller=document.querySelector('[data-testid=contact-list]'), space=document.querySelector('#space');
      const search=document.querySelector('#search'), empty=document.querySelector('#empty');
      window.wheels=[];window.inputs=[];
      scroller.addEventListener('wheel',event=>window.wheels.push(event.isTrusted),{passive:true});
      function render(){
        const start=Math.floor(scroller.scrollTop/56);
        space.style.height=search.value?'0px':'560px';space.innerHTML='';
        if(!search.value)for(let i=start;i<Math.min(10,start+3);i++){
          const row=document.createElement('div');row.dataset.testid='contact-list-item';
          row.style.cssText='position:absolute;top:'+i*56+'px;height:56px;width:300px';
          row.textContent=(${missing}||i!==7)?'Contact '+i:'Target';space.append(row);
        }
      }
      scroller.addEventListener('scroll',render);
      search.oninput=()=>{window.inputs.push(search.value);scroller.scrollTop=0;empty.hidden=true;render();};
      document.querySelector('#clear').onclick=()=>{search.value='';scroller.scrollTop=0;empty.hidden=true;render();};
      render();
    })();</script>`);
  const form = page.locator('#wizard'), search = form.locator('#search');
  const row = form.getByTestId('contact-list-item').filter({ hasText: /^Target$/ });
  return { form, search, row };
}

for (const [engine, type] of Object.entries({ chromium, firefox, webkit })) {
  test(`VIRTUAL-CONTACT ${engine}: accept newly loaded exact content with unchanged scroll metrics`, async () => {
    const browser = await type.launch();
    try {
      const page = await browser.newPage();
      await page.setContent(`<section><input><div data-testid="contact-list" style="height:64px;width:320px;overflow:auto">
        <div data-testid="contact-list-item">Cached</div></div></section>`);
      const form = page.locator('section'), search = form.locator('input');
      const row = form.getByTestId('contact-list-item').filter({ hasText: /^Target$/ });
      await page.evaluate(() => {
        const list = document.querySelector('[data-testid="contact-list"]')!;
        list.addEventListener('wheel', event => {
          if (event.isTrusted) list.firstElementChild!.textContent = 'Target';
        }, { once: true, passive: true });
      });
      await revealUnfilteredContact(form, search, row, 1_000);
      expect(await row.isVisible()).toBe(true);
      await form.evaluate(element => {
        const chip = document.createElement('span'); chip.dataset.testid = 'chip-item'; element.append(chip);
      });
      await expect(revealUnfilteredContact(form, search, row, 300)).rejects.toThrow();
    } finally { await browser.close(); }
  }, 10_000);

  test(`VIRTUAL-CONTACT ${engine}: reveal the exact contact by scrolling before and after clearing`, async () => {
    const browser = await type.launch();
    try {
      const page = await browser.newPage();
      const { form, search, row } = await fixture(page);
      expect(await row.count()).toBe(0);
      await revealUnfilteredContact(form, search, row, 3_000);
      expect(await row.isVisible()).toBe(true);
      await search.fill('Absent');
      await form.locator('#clear').click();
      expect(await row.count()).toBe(0);
      await revealUnfilteredContact(form, search, row, 3_000);
      const proof = await page.evaluate(() => ({
        wheels: (window as unknown as { wheels: boolean[] }).wheels,
        inputs: (window as unknown as { inputs: string[] }).inputs,
      }));
      expect(proof.wheels.length).toBeGreaterThan(0);
      expect(proof.wheels.every(Boolean)).toBe(true);
      expect(proof.inputs).toEqual(['Absent']);
    } finally { await browser.close(); }
  }, 15_000);

  test(`VIRTUAL-CONTACT ${engine}: absent, filtered and loading states cannot pass`, async () => {
    const browser = await type.launch();
    try {
      const page = await browser.newPage();
      let f = await fixture(page, true);
      await expect(revealUnfilteredContact(f.form, f.search, f.row, 800)).rejects.toThrow();
      f = await fixture(page);
      await f.search.fill('Still filtered');
      await expect(revealUnfilteredContact(f.form, f.search, f.row, 300)).rejects.toThrow();
      await expect(expectNoMatchingContacts(f.form, 300)).rejects.toThrow();
      await f.form.locator('#empty').evaluate(element => { (element as HTMLElement).hidden = false; });
      await expectNoMatchingContacts(f.form, 300);
    } finally { await browser.close(); }
  }, 10_000);
}

import tseslint from 'typescript-eslint';
import playwright from 'eslint-plugin-playwright';

// Тесты идут на развёрнутом стенде, поэтому опираются только на то, что видит пользователь:
// data-testid, роли и доступные имена, подписи и текст. Проверенные ID/CSS допускаются; XPath, позиции в списке и паузы запрещены.
// Элемент нельзя проверять подсчётом одинаковых текстов: getByText / getByRole с именем / locator находят и скрытые
// элементы (например, второе меню), и число меняется от состояния страницы. Так упал первый вариант SM-0006.
const COUNT_MSG =
  'Не проверяйте элемент подсчётом одинаковых текстов (toHaveCount на getByText / getByRole с именем / locator): ' +
  'в число попадают скрытые элементы. Найдите адресно data-testid нужного элемента ' +
  'или ограничьте поиск областью с testid: page.getByTestId(\'…\').getByText(…), и проверяйте toBeVisible / toHaveText.';
const countBy = (path) => [
  // expect(page.getByText(…)).toHaveCount(n), expect(page.locator(…)).toHaveCount(n)
  `CallExpression[callee.property.name="toHaveCount"][${path}.callee.name="expect"][${path}.arguments.0.callee.property.name=/^(getByText|locator)$/]`,
  // expect(page.getByRole('…', { name: … })).toHaveCount(n)
  `CallExpression[callee.property.name="toHaveCount"][${path}.callee.name="expect"][${path}.arguments.0.callee.property.name="getByRole"][${path}.arguments.0.arguments.1]`,
];
const countSelectors = [...countBy('callee.object'), ...countBy('callee.object.object')].map((selector) => ({ selector, message: COUNT_MSG }));

function testTags(node) {
  if (!['test', 'setup'].includes(node.callee.name) || node.arguments[0]?.type !== 'Literal') return;
  const prop = node.arguments[1]?.properties?.find(p => (p.key?.name ?? p.key?.value) === 'tag');
  const tags = prop?.value?.type === 'ArrayExpression' ? prop.value.elements : prop ? [prop.value] : [];
  return tags.flatMap(tag => typeof tag?.value === 'string' ? [tag.value] : []);
}

const r7 = { rules: {
  'kind': {
    meta: { type: 'problem', schema: [], messages: { invalid: 'Тег @smoke или @regress должен быть один и соответствовать каталогу теста.' } },
    create(context) { return { CallExpression(node) {
      const tags = testTags(node)?.filter(tag => tag === '@smoke' || tag === '@regress');
      const kind = context.filename.split(/[\\/]/).at(-2) === 'regress' ? '@regress' : '@smoke';
      if (tags && (tags.length !== 1 || tags[0] !== kind)) context.report({ node, messageId: 'invalid' });
    } }; }
  },
  'authored-expectation': {
    meta: {
      type: 'problem',
      schema: [],
      messages: {
        missing: 'Добавьте авторское ожидание с номером и ссылкой на шаг.',
        unverified: 'После комментария ожидания нужна проверка expect в соответствующем test.step.',
      },
    },
    create(context) {
      const steps = [];
      const assertions = [];
      return {
        CallExpression(node) {
          const callee = node.callee;
          if (callee.object?.name === 'test' && callee.property?.name === 'step') {
            const number = /^(\d+)\. /.exec(node.arguments[0]?.value)?.[1];
            if (number) steps.push({ number, body: node.arguments[1]?.body });
          }
          if (callee.type !== 'MemberExpression') return;
          let subject = callee.object;
          while (subject.type === 'MemberExpression') subject = subject.object;
          if (subject.type === 'CallExpression' &&
              (subject.callee.name === 'expect' || subject.callee.object?.name === 'expect')) assertions.push(node);
        },
        'Program:exit'(node) {
          const comments = context.sourceCode.getAllComments().filter(comment => /^\s*Ожидание[ :]/u.test(comment.value));
          if (!comments.length) context.report({ node, messageId: 'missing' });
          for (const [index, comment] of comments.entries()) {
            const link = /^\s*Ожидание (\d+): После шага (\d+)\b/.exec(comment.value);
            const step = steps.find(({ body }) => body?.range[0] < comment.range[0] && comment.range[1] < body.range[1]);
            const till = Math.min(step?.body.range[1] ?? 0, comments[index + 1]?.range[0] ?? Infinity);
            if (Number(link?.[1]) !== index + 1 || link?.[2] !== step?.number ||
                !assertions.some(assertion => assertion.range[0] > comment.range[1] && assertion.range[1] < till)) {
              context.report({ node: comment, messageId: 'unverified' });
            }
          }
        },
      };
    },
  },
  'accounts': {
    meta: { type: 'problem', schema: [], messages: { invalid: 'У каждого теста должен быть ровно один тег @accounts-1, @accounts-2 или @accounts-3.' } },
    create(context) { return { CallExpression(node) {
      const accounts = testTags(node)?.filter(tag => tag.startsWith('@accounts-'));
      if (accounts && (accounts.length !== 1 || !/^@accounts-[123]$/.test(accounts[0]))) context.report({ node, messageId: 'invalid' });
    } }; }
  },
  'stable-locator': {
    meta: { type: 'problem', schema: [], messages: { invalid: 'Нужен устойчивый data-атрибут или проверенный простой ID/CSS с комментарием «Техдолг: …; проверен: уникален и работает; …». XPath, позиции и сложные селекторы запрещены.' } },
    create(context) { return { CallExpression(node) {
      if (node.callee.property?.name !== 'locator') return;
      const arg = node.arguments[0];
      const value = arg?.type === 'Literal' ? arg.value : arg?.type === 'TemplateLiteral' ? arg.quasis.map(q => q.value.cooked).join('VALUE') : '';
      const data = typeof value === 'string' && /^(\[data-(?:testid|index|option|state)=(?:"[^"\]\r\n]+"|'[^'\]\r\n]+')\])+$/.test(value);
      if (data || value === '#sidebar-button-container') return;
      // mark — семантический элемент выделения, только внутри устойчивой области с testid.
      // Допуск синтаксиса не доказывает наличие mark на текущем стенде.
      if (value === 'mark' && node.callee.object?.type === 'CallExpression' && node.callee.object.callee.property?.name === 'getByTestId') return;
      const simple = typeof value === 'string' && /^(?:[a-z][a-z0-9-]*)?(?:#[a-zA-Z][a-zA-Z0-9_-]*|\.[a-zA-Z][a-zA-Z0-9_-]*)(?:\[[a-z][a-z-]*=(?:"[^"\]\r\n]*"|'[^'\]\r\n]*')\])*$/.test(value);
      const comment = context.sourceCode.getAllComments().find(c => c.loc.end.line === node.loc.start.line - 1);
      const documented = comment && /Техдолг:/.test(comment.value) && comment.value.includes(value) && /проверен: уникален и работает;.+/.test(comment.value);
      if (!simple || !documented) context.report({ node, messageId: 'invalid' });
    } }; }
  }
} };

export default [
  { ignores: ['node_modules/**', 'test-results/**', 'playwright-report/**', '.patrol-tmp/**'] },
  {
    files: ['tests/**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    plugins: { playwright, r7 },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'r7/stable-locator': 'error',
      'r7/accounts': 'error',
      'r7/kind': 'error',
      'playwright/no-nth-methods': 'error',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/no-element-handle': 'error',
      'playwright/no-eval': 'error',
      'playwright/no-force-option': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/no-focused-test': 'error',
      'no-restricted-syntax': ['error', ...countSelectors],
    },
  },
  { files: ['tests/web-pc/{smoke,regress}/**/*.spec.ts'], rules: { 'r7/authored-expectation': 'error' } },
];

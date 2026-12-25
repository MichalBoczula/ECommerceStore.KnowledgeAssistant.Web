import { test, expect, Page } from '@playwright/test';
import demo from '../contracts/demo-answer.json';
import { Answer, ContractSection } from '../src/app/features/knowledge/domain/model/answer';

function sample(): Answer {
  return structuredClone(demo) as Answer;
}
function contract(answer: Answer): ContractSection {
  return answer.sections.find((s) => s.type === 'api_contract') as ContractSection;
}
async function prepare(page: Page, answer: Answer) {
  let calls = 0;
  await page.route('**/api/v1/catalog', (route) =>
    route.fulfill({
      json: {
        schemaVersion: 1,
        snapshots: [
          {
            id: 'demo-v1',
            version: 'demo',
            isDemo: true,
            services: ['products', 'payments', 'invoices'],
          },
        ],
        answerMode: answer.answerMode,
        retrievalMode:
          answer.retrievalMode === 'dependency_graph' ? 'local_keyword' : answer.retrievalMode,
      },
    }),
  );
  await page.route('**/api/v1/query', (route) => {
    calls++;
    return route.fulfill({ json: answer });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try the mobile phone example' }).click();
  return () => calls;
}
async function ask(page: Page) {
  await page.getByRole('button', { name: 'Ask Knowledge Assistant', exact: true }).click();
  await expect(page.locator('ka-answer-panel')).toBeVisible();
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
}

test('renders numbered rules, JSON controls and source navigation', async ({ page }, testInfo) => {
  const wire = sample();
  const count = await prepare(page, wire);
  await ask(page);
  await expect(page.getByRole('heading', { name: 'Validation', exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Create a mobile phone', exact: true }),
  ).toBeVisible();
  await expect(page.locator('.section-number')).toHaveText(['1', '2']);
  await page.getByRole('tab', { name: 'Request schema', exact: true }).click();
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(page.locator('ka-json-viewer pre')).toContainText('required');
  await page.getByRole('tab', { name: 'Example request', exact: true }).click();
  await page.getByRole('button', { name: 'Expand all', exact: true }).click();
  await expect(page.locator('ka-json-viewer')).toContainText('storageGb');
  await page.getByRole('button', { name: 'Collapse all', exact: true }).click();
  await page.getByRole('button', { name: 'Expand all', exact: true }).click();
  const citation = page.locator('.citations button').first();
  await citation.click();
  await expect(page.locator('.source-panel')).toHaveAttribute('open', '');
  await expect(page.locator('article.selected')).toBeFocused();
  await page.getByRole('button', { name: 'Back to cited answer' }).click();
  await expect(citation).toBeFocused();
  await page.locator('.source-panel > summary').click();
  await page.getByRole('button', { name: 'Collapse sections', exact: true }).click();
  await expect(page.locator('.answer-section[open]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand sections', exact: true }).click();
  await expect(page.locator('.answer-section[open]')).toHaveCount(2);
  await noOverflow(page);
  expect(count()).toBe(1);
  await page
    .locator('ka-answer-panel')
    .screenshot({ path: testInfo.outputPath('answer-panel.png') });
});

test('renders a documented JSON null example as available', async ({ page }) => {
  const wire = sample();
  Object.assign(contract(wire), {
    requestSchema: { type: ['object', 'null'] },
    exampleRequest: null,
    exampleOrigin: 'openapi',
    exampleSchemaValid: true,
  });
  await prepare(page, wire);
  await ask(page);
  await expect(page.getByRole('tab', { name: 'Example request' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(page.locator('ka-json-viewer pre')).toHaveText('null');
  await expect(page.locator('.verification')).toHaveText('Schema checked');
  await expect(page.locator('.contract-notice')).toHaveCount(0);
});

test('shows the original schema and local references when no example exists', async ({ page }) => {
  const wire = sample();
  Object.assign(contract(wire), {
    exampleRequest: null,
    exampleOrigin: 'unavailable',
    exampleSchemaValid: null,
    requestSchema: { $ref: '#/components/schemas/Node' },
    referenceSchemas: {
      Node: { type: 'object', properties: { next: { $ref: '#/components/schemas/Node' } } },
    },
  });
  await prepare(page, wire);
  await ask(page);
  await expect(page.getByRole('tab', { name: 'Example request' })).toBeDisabled();
  const schema = page.getByRole('tab', { name: 'Request schema' });
  await expect(schema).toHaveAttribute('aria-selected', 'true');
  await schema.focus();
  await schema.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Referenced schemas' })).toBeFocused();
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(page.locator('ka-json-viewer pre')).toContainText('components');
  await expect(page.locator('ka-json-viewer pre')).toContainText('Node');
  await page.getByRole('tab', { name: 'Referenced schemas' }).press('Home');
  await expect(schema).toBeFocused();
  await noOverflow(page);
});

test('distinguishes generated examples, partial answers and evidence limits', async ({ page }) => {
  const wire = sample();
  wire.status = 'partial';
  wire.answerMode = 'model';
  wire.limitations = [
    'The selected policy has no explicit operation link; runtime enforcement was not established.',
  ];
  contract(wire).exampleOrigin = 'generated';
  await prepare(page, wire);
  await ask(page);
  await expect(page.locator('.partial-notice')).toContainText('Some requested information');
  await expect(page.locator('.origin')).toHaveText('Generated example');
  await expect(page.locator('.contract-note')).toContainText(
    'Business validation and successful API execution are not confirmed',
  );
  await expect(page.locator('.limitations')).toContainText('runtime enforcement');
  await expect(page.getByRole('heading', { name: 'Validation', exact: true })).toBeVisible();
});

test('shows unknown verification as unknown, not failed', async ({ page }) => {
  const wire = sample();
  wire.status = 'partial';
  contract(wire).exampleSchemaValid = null;
  await prepare(page, wire);
  await ask(page);
  await expect(page.locator('.verification')).toHaveText('Not verified');
  await expect(page.locator('.verification')).not.toHaveClass(/failed/);
});

test('keeps long schemas and source hashes inside the mobile viewport', async ({ page }) => {
  const wire = sample();
  const section = contract(wire);
  section.path = '/mobile-phones/' + 'very-long-path'.repeat(15);
  section.operationId = 'CreateMobilePhoneWith'.repeat(15);
  section.requestSchema = {
    type: 'object',
    properties: { ['long-property'.repeat(12)]: { description: 'long-value'.repeat(40) } },
  };
  await prepare(page, wire);
  await ask(page);
  await page.getByRole('tab', { name: 'Request schema' }).click();
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await page.locator('.citations button').first().click();
  await noOverflow(page);
});

test('not-found state does not pretend that a contract exists', async ({ page }) => {
  const wire = sample();
  Object.assign(wire, {
    status: 'not_found',
    sections: [],
    sources: [],
    limitations: ['No supporting evidence was returned.'],
  });
  await prepare(page, wire);
  await ask(page);
  await expect(
    page.getByRole('heading', { name: 'No supporting documentation found' }),
  ).toBeVisible();
  await expect(page.locator('ka-contract-viewer')).toHaveCount(0);
  await expect(page.locator('.source-panel')).toHaveCount(0);
});

test('contract tabs are independent when two operations are returned', async ({ page }) => {
  const wire = sample();
  const second = structuredClone(contract(wire));
  second.title = 'Update a mobile phone';
  second.method = 'PUT';
  second.operationId = 'updateMobilePhone';
  wire.sections.push(second);
  await prepare(page, wire);
  await ask(page);
  const viewers = page.locator('ka-contract-viewer');
  await viewers.nth(0).getByRole('tab', { name: 'Request schema' }).click();
  await expect(viewers.nth(0).getByRole('tab', { name: 'Request schema' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(viewers.nth(1).getByRole('tab', { name: 'Example request' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const ids = await page
    .locator('[role="tab"], [role="tabpanel"]')
    .evaluateAll((items) => items.map((item) => item.id));
  expect(new Set(ids).size).toBe(ids.length);
});

test('plain answer text is not rendered as executable HTML', async ({ page }) => {
  const wire = sample();
  wire.sections.push({
    type: 'explanation',
    title: 'Source text',
    content: '<img src=x onerror=alert(1)>',
    sourceIds: [wire.sources[0].id],
  });
  await prepare(page, wire);
  await ask(page);
  await expect(page.locator('.prose')).toHaveText('<img src=x onerror=alert(1)>');
  await expect(page.locator('ka-answer-panel img')).toHaveCount(0);
});

test('problem details are safe and retry only runs after a user action', async ({ page }) => {
  const wire = sample();
  await prepare(page, wire);
  let calls = 0;
  await page.route('**/api/v1/query', (route) => {
    calls++;
    return calls === 1
      ? route.fulfill({
          status: 503,
          contentType: 'application/problem+json',
          json: {
            type: 'about:blank',
            title: 'Service Unavailable',
            status: 503,
            detail: 'provider-private-value',
            instance: '/api/v1/query',
            code: 'answer_verification_failed',
            traceId: 'browser-trace',
            errors: [],
            missingProperties: [],
          },
        })
      : route.fulfill({ json: wire });
  });
  await page.getByRole('button', { name: 'Ask Knowledge Assistant', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('browser-trace');
  await expect(page.getByRole('alert')).not.toContainText('provider-private-value');
  expect(calls).toBe(1);
  await page.getByRole('button', { name: 'Try question again' }).click();
  await expect(page.locator('ka-answer-panel')).toBeVisible();
  expect(calls).toBe(2);
});

test('copies JSON without making another API call', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const wire = sample();
  const count = await prepare(page, wire);
  await ask(page);
  await page.getByRole('button', { name: 'Copy JSON', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'JSON copied' })).toBeVisible();
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))).toEqual(
    contract(wire).exampleRequest,
  );
  expect(count()).toBe(1);
});

test('opens responses for a bodyless GET and preserves query parameters', async ({ page }) => {
  const wire = sample();
  Object.assign(contract(wire), {
    method: 'GET',
    path: '/mobile-phones',
    operationId: 'GetMobilePhones',
    description: 'List active phones.',
    mediaType: '',
    requestSchema: {},
    exampleOrigin: 'unavailable',
    exampleRequest: null,
    exampleSchemaValid: null,
    parameters: [{ name: 'amount', in: 'query', schema: { type: 'integer' } }],
    responses: {
      '200': { description: 'OK' },
      '400': { description: 'Invalid amount' },
      '500': { description: 'Internal error' },
    },
  });
  await prepare(page, wire);
  await ask(page);
  await expect(page.getByText('List active phones.', { exact: true })).toBeVisible();
  const responses = page.getByRole('tab', { name: 'Responses' });
  await expect(responses).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Request schema' })).toHaveCount(0);
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(page.locator('ka-json-viewer pre')).toContainText('Invalid amount');
  await responses.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Parameters' })).toBeFocused();
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(page.locator('ka-json-viewer pre')).toContainText('amount');
  await noOverflow(page);
});

test('searches all services once and labels each service in the same snapshot', async ({
  page,
}) => {
  const answer = sample();
  const names = ['invoices', 'products', 'payments'];
  answer.service = 'all';
  answer.status = 'answered';
  answer.sources = names.map((id) => ({ ...answer.sources[0], id, service: id }));
  answer.sections = names.map((id) => ({
    type: 'explanation',
    title: 'Checkout',
    content: 'Documented facts',
    sourceIds: [id],
  }));
  const calls = await prepare(page, answer);
  await page.locator('select[name=service]').selectOption('all');
  await page.getByRole('button', { name: 'Try the cross-service checkout example' }).click();
  const request = page.waitForRequest('**/api/v1/query');
  await ask(page);
  expect((await request).postDataJSON()).toEqual({
    service: 'all',
    snapshotId: 'demo-v1',
    question: expect.stringContaining('Orders'),
  });
  expect(calls()).toBe(1);
  await expect(page.locator('.answer-section h3 .eyebrow')).toHaveText([
    'Orders / Invoices',
    'Products',
    'Payments',
  ]);
  await noOverflow(page);
});

test('shows operation-specific GitHub and OpenAPI citations for a graph answer', async ({
  page,
}) => {
  const answer = sample();
  answer.service = 'all';
  answer.retrievalMode = 'dependency_graph';
  const git =
    'https://github.com/example/orders/blob/' + answer.sources[0].commitSha + '/Client.cs#L29';
  answer.sources = [
    { ...answer.sources[0], id: 'caller', service: 'invoices', title: 'Client.cs:29', url: git },
    { ...answer.sources[1], id: 'provider', title: 'Lookup phones' },
  ];
  answer.sections = [
    {
      type: 'explanation',
      title: 'Orders / Invoices → Products',
      content: 'Fallback',
      sourceIds: ['caller', 'provider'],
    },
  ];
  answer.dependencyEdges = [
    {
      caller: 'invoices',
      provider: 'products',
      method: 'POST',
      path: '/mobile-phones/by-ids',
      operationId: 'GetMobilePhonesByIds',
      sourceIds: ['caller', 'provider'],
    },
  ];
  const calls = await prepare(page, answer);
  await page.locator('select[name=service]').selectOption('all');
  await page.getByRole('button', { name: 'Try the dependency example' }).click();
  await expect(page.locator('textarea')).toHaveValue('How does Payments depend on Products?');
  await ask(page);
  await expect(page.locator('.answer-badges')).toContainText('Dependency graph');
  const row = page.locator('.dependency-operation');
  await expect(row.locator('code')).toHaveText('POST /mobile-phones/by-ids');
  await expect(row.locator('button')).toHaveCount(2);
  await row.getByRole('button', { name: /Client.cs/ }).click();
  await expect(page.getByRole('link', { name: /Open GitHub/ })).toHaveAttribute('href', git);
  expect(calls()).toBe(1);
  await noOverflow(page);
});

test('clarifies an ambiguous payment once and keeps the original query and snapshot', async ({
  page,
}) => {
  const answer = sample();
  answer.service = 'all';
  answer.status = 'partial';
  answer.clarificationOptions = ['pay', 'checkout'].map((action) => ({
    sourceId: action,
    service: 'payments',
    method: 'POST',
    path: '/payments/{order_id}/' + action,
    operationId: action,
  }));
  answer.sources = answer.clarificationOptions.map((option) => ({
    ...answer.sources[0],
    service: 'payments',
    id: option.sourceId,
  }));
  answer.sections = [
    {
      type: 'explanation',
      title: 'O którą operację chodzi?',
      content: 'Options',
      sourceIds: ['pay', 'checkout'],
    },
  ];
  answer.limitations = [];
  await prepare(page, answer);
  const requests: unknown[] = [];
  await page.route('**/api/v1/query', async (route) => {
    requests.push(route.request().postDataJSON());
    const result =
      requests.length === 1
        ? answer
        : {
            ...answer,
            status: 'answered',
            clarificationOptions: [],
            sections: [
              {
                type: 'explanation',
                title: 'Checkout',
                content: 'Checkout result',
                sourceIds: ['checkout'],
              },
            ],
          };
    await route.fulfill({ json: result });
  });
  await page.locator('select[name=service]').selectOption('all');
  const question = 'Pokaż odpowiedź dla płatności';
  await page.locator('textarea').fill(question);
  await ask(page);
  await expect(page.getByText('O którą operację chodzi?')).toBeVisible();
  const button = page.getByRole('button', { name: /POST .*checkout/ });
  await page.locator('textarea').fill('Different question');
  await expect(button).toBeDisabled();
  await page.locator('textarea').fill(question);
  await noOverflow(page);
  await button.click();
  await expect(page.getByText('Checkout result')).toBeVisible();
  const first = { question, service: 'all', snapshotId: 'demo-v1' };
  expect(requests).toEqual([first, { ...first, operationSourceId: 'checkout' }]);
});

test('sends only scoped follow-up hints and clears them for a new conversation', async ({
  page,
}) => {
  const answer = sample();
  const context = {
    snapshotId: answer.snapshotId,
    service: answer.service,
    topic: 'Show mobile phones',
    lastQuestion: '',
    operationSourceIds: ['phone-list'],
  };
  answer.conversation = context;
  await prepare(page, answer);
  const requests: Record<string, unknown>[] = [];
  page.on('request', (req) => {
    if (req.url().endsWith('/api/v1/query')) requests.push(req.postDataJSON());
  });
  await ask(page);
  await expect(page.locator('.conversation')).toContainText(context.topic);
  await page.locator('#question').fill('Show me the response');
  await ask(page);
  expect(requests[0]).not.toHaveProperty('conversation');
  expect(requests[1]['conversation']).toEqual(context);
  await page.getByRole('button', { name: 'New conversation' }).click();
  await expect(page.locator('#question')).toHaveValue('');
  await expect(page.locator('ka-answer-panel')).toHaveCount(0);
  await page.locator('#question').fill('Another topic');
  await ask(page);
  expect(requests[2]).not.toHaveProperty('conversation');
  await page.locator('select[name=service]').selectOption('payments');
  await expect(page.locator('.conversation')).toHaveCount(0);
  await noOverflow(page);
});

test('keeps partial findings and their service citations together until scope changes', async ({
  page,
}) => {
  const answer = sample();
  answer.service = 'all';
  answer.status = 'partial';
  answer.limitations = ['Invoice eligibility after payment failure was not established.'];
  answer.sources = ['payments', 'invoices'].map((service) => ({
    ...answer.sources[0],
    service,
    id: service,
    title: 'Order status',
  }));
  answer.sections = [
    {
      type: 'explanation',
      title: 'Payment failure',
      content: 'The payment was declined.',
      sourceIds: ['payments', 'invoices'],
    },
  ];
  const calls = await prepare(page, answer);
  const scope = page.locator('select[name=service]');
  await scope.selectOption('all');
  await page.getByRole('button', { name: 'Try the payment failure example' }).click();
  await expect(page.locator('#question')).toHaveValue(
    'Can an invoice be issued if payment fails for an order?',
  );
  await ask(page);
  await expect(page.locator('ka-answer-panel')).toHaveCount(1);
  await expect(page.locator('.badge.partial')).toHaveText('Partial answer');
  await expect(page.locator('.answer-tools')).toContainText('1 section · 2 sources');
  await expect(page.locator('.partial-notice li')).toHaveText(answer.limitations);
  await expect(page.locator('.citations button')).toHaveText([
    '[1] Payments · Order status',
    '[2] Orders / Invoices · Order status',
  ]);
  await page
    .getByRole('button', { name: /Open source 2.*Orders \/ Invoices.*Order status/ })
    .click();
  const card = page.locator('.source-grid .selected');
  await expect(card).toBeFocused();
  await expect(card).toContainText('Orders / Invoices');
  await expect(card).toContainText(answer.sources[1].commitSha);
  await expect(card).toContainText(answer.snapshotId);
  await noOverflow(page);
  await scope.selectOption('products');
  await expect(page.locator('ka-answer-panel')).toHaveCount(0);
  expect(calls()).toBe(1);
  Object.assign(answer, sample());
  await page.getByRole('button', { name: 'Try the mobile phone example' }).click();
  const request = page.waitForRequest('**/api/v1/query');
  await ask(page);
  expect((await request).postDataJSON().service).toBe('products');
  await expect(page.locator('.partial-notice')).toHaveCount(0);
  await expect(page.locator('.citations')).not.toHaveCount(0);
  expect(calls()).toBe(2);
});

test('pages the same answer locally and keeps the original follow-up context', async ({ page }) => {
  const answer = sample();
  answer.conversation = {
    snapshotId: answer.snapshotId,
    service: answer.service,
    topic: 'Phone validation',
    lastQuestion: 'Show validation',
    operationSourceIds: [],
  };
  answer.sections = Array.from({ length: 9 }, (_, i) => ({
    type: 'explanation',
    title: 'Finding ' + (i + 1),
    content: 'Evidence ' + (i + 1),
    sourceIds: [answer.sources[i % answer.sources.length].id],
  }));
  const calls = await prepare(page, answer);
  await ask(page);
  const parts = page.getByRole('navigation', { name: 'Answer parts' });
  await expect(parts).toContainText('Part 1 of 3');
  await expect(page.locator('.section-number')).toHaveText(['1', '2', '3', '4']);
  await page.locator('#question').fill('Proszę zwróć mi 2 część materiałów');
  await ask(page);
  await expect(parts).toContainText('Part 2 of 3');
  await expect(page.locator('.section-number')).toHaveText(['5', '6', '7', '8']);
  await page.locator('.citations button').first().click();
  await expect(page.locator('article.selected')).toHaveAttribute(
    'data-source-id',
    answer.sources[4 % answer.sources.length].id,
  );
  await page.getByRole('button', { name: 'Continue to part 3' }).click();
  await expect(page.locator('article.selected')).toHaveCount(0);
  await expect(page.locator('.section-number')).toHaveText(['9']);
  await expect(parts.getByText('Next part')).toBeDisabled();
  await page.locator('#question').fill('part 4');
  await ask(page);
  await expect(parts.getByRole('alert')).toContainText('1 to 3');
  await parts.getByText('Previous part').click();
  await expect(parts).toContainText('Part 2 of 3');
  await noOverflow(page);
  expect(calls()).toBe(1);
  const request = page.waitForRequest('**/api/v1/query');
  await page.locator('#question').fill('Explain the validation in part 2');
  await ask(page);
  expect((await request).postDataJSON().conversation).toEqual(answer.conversation);
  await expect(parts).toContainText('Part 1 of 3');
  expect(calls()).toBe(2);
});

test('offers scoped questions on demand without replacing a draft or changing the snapshot', async ({
  page,
}) => {
  const answer = sample();
  const operation = contract(answer);
  operation.method = 'GET';
  operation.parameters = [{ in: 'query', name: 'amount', schema: { type: 'integer' } }];
  answer.conversation = {
    snapshotId: answer.snapshotId,
    service: answer.service,
    topic: 'Jak pobrać telefony?',
    lastQuestion: '',
    operationSourceIds: operation.sourceIds,
  };
  const calls = await prepare(page, answer);
  await page.locator('#question').fill(answer.conversation.topic);
  await ask(page);
  const prompts = page.getByRole('region', { name: 'Dopytaj o szczegóły' });
  const button = prompts.getByRole('button', { name: 'Co jeśli amount wynosi 0?' });
  await expect(button).toBeVisible();
  expect(calls()).toBe(1);
  await noOverflow(page);
  await page.locator('#question').fill('My unsent draft');
  await expect(prompts).toHaveCount(0);
  await page.locator('#question').clear();
  const request = page.waitForRequest('**/api/v1/query');
  await button.click();
  expect((await request).postDataJSON()).toEqual({
    service: answer.service,
    snapshotId: answer.snapshotId,
    conversation: answer.conversation,
    question: 'Co jeśli amount wynosi 0?',
  });
  await expect(prompts).toBeVisible();
  await expect(button).toHaveCount(0);
  expect(calls()).toBe(2);
  await page.getByRole('button', { name: 'New conversation' }).click();
  await expect(prompts).toHaveCount(0);
});

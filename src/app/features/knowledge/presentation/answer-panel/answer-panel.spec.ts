import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import demo from '../../../../../../contracts/demo-answer.json';
import { Answer, ContractSection } from '../../domain/model/answer';
import { ContractViewer } from '../contract-viewer/contract-viewer';
import { AnswerPanel, liveDocsUrl } from './answer-panel';

@Component({ selector: 'ka-contract-viewer', template: '<code>{{ section.path }}</code>' })
class ContractStub {
  @Input() section!: ContractSection;
}
async function render(override: Partial<Answer> = {}) {
  TestBed.configureTestingModule({ imports: [AnswerPanel] });
  TestBed.overrideComponent(AnswerPanel, {
    remove: { imports: [ContractViewer] },
    add: { imports: [ContractStub] },
  });
  const fixture = TestBed.createComponent(AnswerPanel);
  fixture.componentRef.setInput('answer', { ...structuredClone(demo), ...override } as Answer);
  fixture.componentRef.setInput('question', 'Explain mobile phone validation');
  await fixture.whenStable();
  return { fixture, root: fixture.nativeElement as HTMLElement };
}
describe('Answer panel', () => {
  it('keeps the checkout explanation, citations and directed calls together', async () => {
    const ids = ['payments', 'invoices', 'products'];
    const { root } = await render({
      service: 'all',
      retrievalMode: 'azure_hybrid',
      status: 'partial',
      sections: [
        {
          type: 'explanation',
          title: 'Checkout',
          content: 'Checkout uses a cart.',
          sourceIds: ids,
        },
      ],
      sources: ids.map((id) => ({ ...demo.sources[0], id, service: id })),
      dependencyEdges: [
        {
          caller: 'payments',
          provider: 'invoices',
          method: 'GET',
          path: '/orders',
          operationId: 'readOrder',
          sourceIds: ids.slice(0, 2),
        },
      ],
    });
    expect(root.querySelector('.prose')?.textContent).toContain('Checkout uses a cart.');
    expect(root.querySelector('h3 .eyebrow')?.textContent).toContain(
      'Payments · Orders / Invoices · Products',
    );
    expect(root.querySelector('.dependency-operation')?.textContent).toContain(
      'Payments → Orders / Invoices',
    );
    expect(root.querySelector('.dependency-operation')?.textContent).toContain('GET /orders');
    expect(root.querySelectorAll('.section-content > ka-source-citations button').length).toBe(3);
  });
  it('labels each cross-service section with the cited service', async () => {
    const names = ['invoices', 'products', 'payments'];
    const { root } = await render({
      service: 'all',
      sections: names.map((id) => ({
        type: 'explanation',
        title: 'Checkout',
        content: 'Documented flow',
        sourceIds: [id],
      })),
      sources: names.map((id) => ({ ...demo.sources[0], id, service: id })),
    });
    expect(
      Array.from(root.querySelectorAll('h3 .eyebrow'), (el) => el.textContent?.trim()),
    ).toEqual(['Orders / Invoices', 'Products', 'Payments']);
  });
  it('opens and focuses the cited source, then returns focus to the citation', async () => {
    const { fixture, root } = await render();
    const citation = root.querySelector('ka-source-citations button') as HTMLButtonElement;
    citation.click();
    await fixture.whenStable();
    const panel = root.querySelector('.source-panel') as HTMLDetailsElement;
    const selected = root.querySelector('article.selected');
    expect(panel.open).toBe(true);
    expect(document.activeElement).toBe(selected);
    (root.querySelector('.return-to-answer') as HTMLButtonElement).click();
    expect(document.activeElement).toBe(citation);
    panel.open = false;
    citation.click();
    expect(panel.open).toBe(true);
  });
  it('opens and closes answer sections without changing answer content', async () => {
    const { root } = await render();
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('.answer-tools button')];
    buttons.find((b) => b.textContent?.includes('Collapse'))!.click();
    expect(
      [...root.querySelectorAll<HTMLDetailsElement>('.answer-section')].every((d) => !d.open),
    ).toBe(true);
    buttons.find((b) => b.textContent?.includes('Expand'))!.click();
    expect(
      [...root.querySelectorAll<HTMLDetailsElement>('.answer-section')].every((d) => d.open),
    ).toBe(true);
  });
  it('shows partial evidence and limitations alongside supported sections', async () => {
    const { root } = await render({
      status: 'partial',
      limitations: ['No operation link established.'],
    });
    expect(root.querySelector('.partial-notice')?.textContent).toContain(
      'Some requested information',
    );
    expect(root.querySelector('.limitations')?.textContent).toContain('No operation link');
    expect(root.querySelectorAll('.answer-section').length).toBe(2);
  });
  it('renders a useful not-found state without empty source controls', async () => {
    const { root } = await render({ status: 'not_found', sections: [], sources: [] });
    expect(root.querySelector('.empty-answer')?.textContent).toContain(
      'No supporting documentation',
    );
    expect(root.querySelector('.source-panel')).toBe(null);
  });
  it('renders model and source text as text, not HTML', async () => {
    const { root } = await render({
      sections: [
        {
          type: 'explanation',
          title: 'Source text',
          content: '<img src=x onerror=alert(1)>',
          sourceIds: [demo.sources[0].id],
        },
      ],
    });
    expect(root.querySelector('.prose')?.textContent).toContain('<img');
    expect(root.querySelector('img')).toBe(null);
  });
  it('distinguishes expected behavior from an observed failed run', async () => {
    const { root } = await render({
      sections: [
        {
          type: 'scenario',
          title: 'Expected',
          content: 'Then reject',
          executionStatus: null,
          sourceIds: [],
        },
        {
          type: 'scenario',
          title: 'Observed',
          content: 'Failed step',
          executionStatus: 'failed',
          observedResponse: {
            operationId: 'GetMobilePhones',
            executionId: 'run-1',
            attachment: 'a.json',
            sha256: 'a'.repeat(64),
            statusCode: 200,
            mediaType: 'application/json',
            redacted: true,
            body: [{ name: 'Aspen Phone', id: '[redacted]' }],
          },
          sourceIds: [],
        },
      ],
    });
    expect(root.textContent).toContain('Expected business behavior');
    expect(root.textContent).toContain('Observed run: failed');
    expect(root.textContent).toContain('Observed HTTP 200');
    expect(root.textContent).toContain('Some values are masked');
    expect(root.textContent).toContain('run-1');
    expect(root.querySelectorAll('ka-json-viewer')).toHaveLength(1);
  });
  it('renders BDD tables and doc strings without treating source content as markup', async () => {
    const { root } = await render({
      sections: [
        {
          type: 'scenario',
          title: 'Catalogue',
          sourceIds: [],
          content: 'Original BDD text',
          steps: [
            {
              keyword: 'Given',
              text: 'these phones',
              rows: [
                ['Name', 'Price'],
                ['<img src=x>', '100'],
              ],
            },
            { keyword: 'Then', text: 'the body is', docString: '{"count":1}' },
          ],
        },
      ],
    });
    expect(root.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(root.querySelector('tbody')?.textContent).toContain('<img src=x>');
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('{"count":1}');
    expect(root.querySelector('.status[data-status]')).toBeNull();
    expect(root.querySelector<HTMLDetailsElement>('details.raw')?.open).toBe(false);
  });
  it('keeps elapsed time and nested step outcomes separate from the run status', async () => {
    const { root } = await render({
      sections: [
        {
          type: 'scenario',
          title: 'Checkout',
          sourceIds: [],
          content: '{"steps":[]}',
          executionStatus: 'broken',
          durationMs: 1250,
          steps: [
            { keyword: 'When', text: 'I pay', status: 'failed', durationMs: 0 },
            { text: 'Retry', status: 'skipped', depth: 1 },
          ],
        },
      ],
    });
    expect(root.querySelector('.meta')?.textContent).toContain('1.25 s');
    expect(root.querySelectorAll('.time')).toHaveLength(2);
    expect(root.textContent).toContain('0 ms');
    expect(root.querySelectorAll('[data-status="skipped"]')).toHaveLength(1);
    expect(root.querySelector<HTMLDetailsElement>('details.raw')?.open).toBe(false);
  });
  it('clears source/disclosure state when another answer arrives', async () => {
    const { root, fixture } = await render();
    (root.querySelector('ka-source-citations button') as HTMLButtonElement).click();
    fixture.componentInstance.setSectionsOpen(false);
    fixture.componentRef.setInput('answer', { ...structuredClone(demo), requestId: 'new-answer' });
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedSource()).toBe(null);
    expect((root.querySelector('.source-panel') as HTMLDetailsElement).open).toBe(false);
    expect(
      [...root.querySelectorAll<HTMLDetailsElement>('.answer-section')].every((d) => d.open),
    ).toBe(true);
  });
  it('does not invent a source number for a missing citation', async () => {
    const { root } = await render({
      sections: [
        { type: 'explanation', title: 'Unknown', content: 'Source absent', sourceIds: ['missing'] },
      ],
    });
    expect(root.textContent).toContain('Source unavailable');
    expect(root.querySelector('ka-source-citations button')).toBe(null);
  });
});
describe('LiveDocs links', () => {
  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    '/relative',
    'file:///tmp/example',
    'https://user:password@example.test',
    null,
  ])('rejects unsafe or unavailable URL %s', (value) => {
    expect(liveDocsUrl(value)).toBe(null);
  });
  it('preserves an absolute HTTP(S) documentation URL', () => {
    expect(liveDocsUrl('https://docs.example.test/livedoc/v1/openapi.json')).toBe(
      'https://docs.example.test/livedoc/v1/openapi.json',
    );
  });
});

it('keeps the original question visible and exposes service-specific questions on demand', async () => {
  const { root } = await render({
    service: 'all',
    subquestions: [
      { service: 'invoices', question: 'How is the order handled?' },
      { service: 'payments', question: 'What happens after a timeout?' },
    ],
  });
  const plan = root.querySelector<HTMLDetailsElement>('details.scope-plan')!;
  expect(plan.open).toBe(false);
  plan.querySelector('summary')!.click();
  expect(plan.open).toBe(true);
  expect(plan.textContent).toContain('Orders / Invoices');
  expect(plan.textContent).toContain('What happens after a timeout?');
  expect(root.querySelector('h2')?.textContent).toContain('Explain mobile phone validation');
});

it('identifies compact validation sources even when only one service supplied evidence', async () => {
  const { root } = await render({ service: 'all', status: 'partial', limitations: [] });
  const citation = root.querySelector('.rule .compact button')!;
  expect(citation.textContent).toContain('Products · Source');
  expect(citation.getAttribute('aria-label')).toContain('Products · Mobile phone validation');
  expect(root.querySelector('.partial-notice')).not.toBeNull();
  expect(root.querySelector('.partial-notice a')).toBeNull();
});

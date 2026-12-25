import demo from '../../../../../contracts/demo-answer.json';
import { Answer, ContractSection } from '../domain/model/answer';
import { followUps } from './follow-ups';

function sample() {
  const a = structuredClone(demo) as Answer;
  const contract = a.sections.find((s): s is ContractSection => s.type === 'api_contract')!;
  a.conversation = {
    service: a.service,
    snapshotId: a.snapshotId,
    topic: 'Show the phone catalog',
    lastQuestion: '',
    operationSourceIds: contract.sourceIds,
  };
  return { a, contract };
}

describe('Contextual follow-ups', () => {
  it('uses only numeric query fields from the selected operation', () => {
    const { a, contract } = sample();
    contract.method = 'GET';
    contract.parameters = [
      { in: 'path', name: 'id', schema: { type: 'integer' } },
      { in: 'query', name: 'skip this', schema: { type: 'number' } },
      { in: 'query', name: 'amount', schema: { type: 'integer' } },
    ];
    contract.responses = { '200': {} };
    expect(followUps(a, 'List phones')?.questions).toEqual([
      'What if amount is 0?',
      'Show related tests',
      'What can go wrong?',
    ]);
    a.conversation!.operationSourceIds = ['other'];
    expect(followUps(a, 'List phones')?.questions.join()).not.toContain('amount');
  });
  it('prioritizes tests after a constraint, without repeating the submitted prompt', () => {
    const { a } = sample();
    a.conversation!.topic = 'Jak dodać telefon?';
    a.conversation!.lastQuestion = 'Co jeśli to się nie uda?';
    const prompts = followUps(a, 'Pokaż odpowiedź JSON')!.questions;
    expect(prompts[0]).toBe('Pokaż powiązane testy');
    expect(prompts).not.toContain('Pokaż odpowiedź JSON');
    expect(prompts).not.toContain('Pokaż reguły walidacji');
  });
  it('checks evidence on later pages and limits suggestions to three', () => {
    const { a } = sample();
    a.sections.push(...Array(5).fill(a.sections[0]), {
      type: 'scenario',
      title: 'BDD',
      sourceIds: ['test'],
      content: 'test',
    });
    const prompts = followUps(a, 'Create')!.questions;
    expect(prompts.length).toBeLessThanOrEqual(3);
    expect(prompts).not.toContain('Show related tests');
  });
  it('skips missing, stale, ambiguous or empty context', () => {
    const { a } = sample();
    for (const conversation of [
      undefined,
      { ...a.conversation!, service: 'users' },
      { ...a.conversation!, snapshotId: 'other' },
      { ...a.conversation!, operationSourceIds: [] },
      { ...a.conversation!, operationSourceIds: ['x', 'x'] },
    ])
      expect(followUps({ ...a, conversation }, 'Create')).toBeNull();
    expect(followUps({ ...a, status: 'not_found' }, 'Create')).toBeNull();
    expect(
      followUps(
        {
          ...a,
          clarificationOptions: [
            { service: 'products', sourceId: 'a', path: '/a', method: 'GET', operationId: 'a' },
          ],
        },
        'Create',
      ),
    ).toBeNull();
  });
  it('keeps multiple operations unselected and signals clarification', () => {
    const { a } = sample();
    a.service = 'all';
    a.conversation!.service = 'all';
    a.conversation!.operationSourceIds = ['x', 'y'];
    const result = followUps(a, 'Checkout')!;
    expect(result.hint).toContain('choose an operation');
    expect(result.questions).toContain('Show related tests');
  });
});

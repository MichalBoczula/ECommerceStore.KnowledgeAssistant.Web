import { Answer, ContractSection } from '../domain/model/answer';

export interface FollowUps {
  heading: string;
  hint: string;
  questions: string[];
}

// Keep the submitted wording within the API's conversation.intent grammar.
// Only the API can resolve operation IDs and verify related sources.
function numericField(contract: ContractSection): string | undefined {
  for (const parameter of contract.parameters ?? []) {
    if (!parameter || typeof parameter !== 'object' || Array.isArray(parameter)) continue;
    const { name, schema } = parameter;
    if (
      parameter['in'] !== 'query' ||
      typeof name !== 'string' ||
      !/^[a-zA-Z_][\w.-]{0,62}[\w]?$/.test(name)
    )
      continue;
    if (
      schema &&
      typeof schema === 'object' &&
      !Array.isArray(schema) &&
      (schema['type'] === 'integer' || schema['type'] === 'number')
    )
      return name;
  }
  return undefined;
}

export function followUps(answer: Answer, question: string): FollowUps | null {
  const context = answer.conversation;
  if (
    !context ||
    context.snapshotId !== answer.snapshotId ||
    context.service !== answer.service ||
    answer.clarificationOptions?.length ||
    answer.status === 'not_found' ||
    !answer.sections.length ||
    !context.operationSourceIds.length ||
    new Set(context.operationSourceIds).size !== context.operationSourceIds.length
  )
    return null;

  const multi = context.operationSourceIds.length > 1;
  const polish =
    /[ąćęłńóśźż]|\b(jak\w*|co|czy|gdy|kiedy|pokaz|podaj|ktore|ktory|dlaczego|dla)\b/i.test(
      context.topic,
    );
  const local = (pl: string, en: string) => (polish ? pl : en);
  const questions: string[] = [];
  const add = (value: string) => {
    if (value.toLowerCase() !== question.trim().toLowerCase()) questions.push(value);
  };
  // Inspect the entire answer, including parts the user has not opened yet.
  const sections = answer.sections;
  const contract =
    !multi &&
    sections.find(
      (s): s is ContractSection =>
        s.type === 'api_contract' && s.sourceIds.includes(context.operationSourceIds[0]),
    );
  const field = contract && numericField(contract);
  const tests = local('Pokaż powiązane testy', 'Show related tests');
  if (context.lastQuestion && !sections.some((s) => s.type === 'scenario')) add(tests);
  if (field && !context.lastQuestion)
    add(local('Co jeśli ' + field + ' wynosi 0?', 'What if ' + field + ' is 0?'));
  if (!contract || !Object.keys(contract.responses ?? {}).length)
    add(local('Pokaż odpowiedź JSON', 'Show me the JSON response'));
  if (
    !sections.some((s) => s.type === 'validation') &&
    (!contract || !['GET', 'HEAD'].includes(contract.method))
  )
    add(local('Pokaż reguły walidacji', 'Show validation rules'));
  if (!context.lastQuestion && !sections.some((s) => s.type === 'scenario')) add(tests);
  if (!context.lastQuestion) add(local('Co jeśli to się nie uda?', 'What can go wrong?'));
  if (!contract && !multi) add(local('Pokaż schemat żądania', 'Show the request schema'));
  if (!questions.length) return null;
  return {
    heading: local('Dopytaj o szczegóły', 'Explore this answer'),
    hint: multi
      ? local(
          'Przy pytaniu o jedną operację wybierzesz ją w kolejnym kroku.',
          'For operation-specific questions, choose an operation in the next step.',
        )
      : '',
    questions: questions.slice(0, 3),
  };
}

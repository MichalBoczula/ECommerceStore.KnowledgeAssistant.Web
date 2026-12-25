import { Section } from '../../domain/model/answer';

export interface AnswerPart {
  start: number;
  sections: Section[];
}

// Display targets only. Keep a contract, a scenario and its citations atomic.
const sectionLimit = 4;
const byteTarget = 32_000;

export function answerParts(sections: Section[]): AnswerPart[] {
  const parts: AnswerPart[] = [];
  const encoder = new TextEncoder();
  let bytes = 0;
  sections.forEach((section, index) => {
    const size = encoder.encode(JSON.stringify(section)).byteLength;
    let part = parts.at(-1);
    if (!part || part.sections.length >= sectionLimit || bytes + size > byteTarget) {
      part = { start: index, sections: [] };
      parts.push(part);
      bytes = 0;
    }
    part.sections.push(section);
    bytes += size;
  });
  return parts;
}

// Only standalone navigation requests qualify. A new question must still reach the API.
export function requestedPart(text: string, current: number): number | undefined {
  const command = text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replaceAll('ł', 'l')
    .replace(/\p{M}/gu, '')
    .replace(/[.?!]+$/, '')
    .replace(/\s+/g, ' ')
    .replace(/^(?:please|prosze)[, ]+/, '')
    .replace(/^(?:show|give|pokaz|wyswietl|zwroc|podaj) (?:me |mi )?(?:the )?/, '')
    .replace(/ (?:materialow|odpowiedzi|of the answer|please)$/, '');
  if (/^(?:next part|continue|dalej|kontynuuj|(?:kolejna|nastepna) czesc)$/.test(command))
    return current + 1;
  if (/^(?:previous part|poprzednia czesc)$/.test(command)) return current - 1;
  if (/^(?:second part|druga czesc)$/.test(command)) return 2;
  if (/^(?:first part|pierwsza czesc)$/.test(command)) return 1;
  const match = /^(?:(?:part|czesc) (\d+)|(\d+)\.? czesc)$/.exec(command);
  return match ? Number(match[1] ?? match[2]) : undefined;
}

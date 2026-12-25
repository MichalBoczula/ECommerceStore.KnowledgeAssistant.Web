import { Section } from '../../domain/model/answer';
import { answerParts, requestedPart } from './answer-parts';

describe('answer parts', () => {
  it('counts UTF-8 bytes and keeps oversized sections intact, ordered and cited', () => {
    const sections: Section[] = ['ł'.repeat(9000), 'a'.repeat(15000), 'ą'.repeat(65000), 'end'].map(
      (content, index) => ({
        type: 'explanation',
        title: 'Section',
        content,
        sourceIds: [String(index)],
      }),
    );
    const parts = answerParts(sections);
    expect(parts.map((part) => part.start)).toEqual([0, 1, 2, 3]);
    expect(parts.flatMap((part) => part.sections)).toEqual(sections);
    expect(answerParts([])).toEqual([]);
  });
  it('recognizes standalone commands and leaves substantive questions alone', () => {
    expect(requestedPart('Please show me the next part.', 2)).toBe(3);
    expect(requestedPart('Proszę zwróć mi 2 część materiałów', 1)).toBe(2);
    expect(requestedPart('Pokaż drugą część', 1)).toBe(2);
    expect(requestedPart('czesc 12', 1)).toBe(12);
    expect(requestedPart('poprzednia część', 2)).toBe(1);
    expect(requestedPart('What does part 2 mean?', 1)).toBeUndefined();
    expect(requestedPart('next payment', 1)).toBeUndefined();
  });
});

import { SubCriteriaType } from '../generated/prisma/client';
import { findMissingScoredTitles } from './evaluation-validation';

describe('evaluation submission validation', () => {
  it('finds missing scored sub-criteria', () => {
    const missing = findMissingScoredTitles(
      [
        { id: 1, title: 'GPA', type: SubCriteriaType.SCORED },
        { id: 2, title: 'Interview', type: SubCriteriaType.SCORED },
        { id: 3, title: 'Suggestion', type: SubCriteriaType.TEXT },
      ],
      [
        { subCriteriaId: 1, score: 40 },
        { subCriteriaId: 2, score: null },
      ],
    );

    expect(missing).toEqual(['Interview']);
  });

  it('does not require text sub-criteria', () => {
    expect(
      findMissingScoredTitles(
        [{ id: 1, title: 'Suggestion', type: SubCriteriaType.TEXT }],
        [],
      ),
    ).toEqual([]);
  });
});

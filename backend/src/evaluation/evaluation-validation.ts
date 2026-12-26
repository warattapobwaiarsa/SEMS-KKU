import { SubCriteriaType } from '../generated/prisma/client';

export interface SubmittedItem {
  subCriteriaId: number;
  score: number | null;
}

export interface SubmittedSubCriteria {
  id: number;
  title: string;
  type: SubCriteriaType;
}

export function findMissingScoredTitles(
  subCriteria: SubmittedSubCriteria[],
  items: SubmittedItem[],
): string[] {
  const scores = new Map(items.map((item) => [item.subCriteriaId, item.score]));

  return subCriteria
    .filter((item) => item.type === SubCriteriaType.SCORED)
    .filter(
      (item) =>
        scores.get(item.id) === undefined || scores.get(item.id) === null,
    )
    .map((item) => item.title);
}

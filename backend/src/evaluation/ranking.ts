export interface RankableFinalScore {
  studentCode: string;
  average: number;
}

export function compareApplicantRanking(
  a: RankableFinalScore,
  b: RankableFinalScore,
): number {
  if (a.average !== b.average) {
    return b.average - a.average;
  }
  return a.studentCode.localeCompare(b.studentCode);
}

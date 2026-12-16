import { compareApplicantRanking } from './ranking';

describe('compareApplicantRanking', () => {
  it('orders higher final scores first', () => {
    const rows = [
      { studentCode: '65000001', average: 80 },
      { studentCode: '65000002', average: 90 },
    ];

    expect(rows.sort(compareApplicantRanking)).toEqual([
      { studentCode: '65000002', average: 90 },
      { studentCode: '65000001', average: 80 },
    ]);
  });

  it('uses student code ascending when final scores tie', () => {
    const rows = [
      { studentCode: '65000003', average: 85.123456 },
      { studentCode: '65000001', average: 85.123456 },
      { studentCode: '65000002', average: 85.123456 },
    ];

    expect(
      rows.sort(compareApplicantRanking).map((row) => row.studentCode),
    ).toEqual(['65000001', '65000002', '65000003']);
  });

  it('does not use rounded display scores for tie-breaking', () => {
    const rows = [
      { studentCode: '65000002', average: 80.004 },
      { studentCode: '65000001', average: 80.003 },
    ];

    expect(rows.sort(compareApplicantRanking)[0].studentCode).toBe('65000002');
  });
});

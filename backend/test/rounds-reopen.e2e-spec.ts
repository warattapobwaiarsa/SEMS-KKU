/**
 * e2e test ของการเปิดรอบทุนที่ปิดแล้วอีกครั้ง (CLOSED -> OPEN)
 *
 * ครอบคลุม:
 * - ADMIN เท่านั้น (EVALUATOR ได้ 403)
 * - เปิดได้เฉพาะรอบ CLOSED (OPEN ได้ 409 INVALID_ROUND_STATUS)
 * - บล็อกเมื่อ allocation FINALIZED (409 ALLOCATION_FINALIZED)
 * - reason ต้องไม่ว่าง
 * - คง openedAt เดิม, ล้าง closedAt, เขียน audit log พร้อม reason
 * - หลัง reopen: evaluator list/read/save/submit/PATCH กลับมาใช้ได้
 *   และผลที่ SUBMITTED อยู่แล้วยังคง SUBMITTED
 *
 * ใช้ FakePrisma in-memory — ไม่ต่อฐานข้อมูลจริง
 * [FR-RND-08] [FR-RND-10] [BR-RND-04] [NFR-DAT-03] [BR-EVL-09] [BR-EVL-14]
 */
import { INestApplication } from '@nestjs/common';
import {
  AllocationStatus,
  EvaluationStatus,
  RoundStatus,
} from '@prisma/client';
import request from 'supertest';
import { App } from 'supertest/types';
import { sessionCookieFor } from './helpers/auth';
import { FakePrisma } from './helpers/fake-prisma';
import { createTestApp } from './helpers/test-app';

const API = '/api/v1';
const ADMIN_ID = 1;
const EVALUATOR_A_ID = 2;
const EVALUATOR_B_ID = 3;
const CLOSED_ROUND_ID = 3;
const CLOSED_ROUND_APPLICANT_ID = 4;
const OPEN_ROUND_ID = 2;

interface DataBody<T> {
  data: T;
}

interface ErrorBody {
  success: boolean;
  statusCode: number;
  errorCode: string;
}

let currentFake: FakePrisma | undefined;

function cookieFor(userId: number): string {
  if (currentFake === undefined) {
    throw new Error('FakePrisma ยังไม่ถูก initialize');
  }
  return sessionCookieFor(currentFake, userId);
}

function bodyOf<T>(res: { body: unknown }): T {
  return res.body as T;
}

function reopen(
  app: INestApplication,
  roundId: number,
  userId: number,
  reason: string,
) {
  return request(app.getHttpServer() as App)
    .post(`${API}/scholarship-rounds/${roundId}/reopen`)
    .set('Cookie', cookieFor(userId))
    .send({ reason });
}

describe('Reopen round (e2e)', () => {
  let app: INestApplication;
  let fake: FakePrisma;

  beforeAll(async () => {
    fake = new FakePrisma();
    currentFake = fake;
    app = await createTestApp(fake);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    fake.reset();
  });

  it('reopens a CLOSED round and restores evaluator list/read/save/submit/PATCH', async () => {
    const submittedAt = new Date('2026-10-06T08:00:00.000Z');
    fake.seedEvaluation({
      evaluatorId: EVALUATOR_A_ID,
      applicantId: CLOSED_ROUND_APPLICANT_ID,
      status: EvaluationStatus.SUBMITTED,
      totalScore: 100,
      submittedAt,
      items: [
        { subCriteriaId: 1, score: 40 },
        { subCriteriaId: 2, score: 30 },
        { subCriteriaId: 3, score: 30 },
      ],
    });
    fake.seedEvaluation({
      evaluatorId: EVALUATOR_B_ID,
      applicantId: CLOSED_ROUND_APPLICANT_ID,
      status: EvaluationStatus.DRAFT,
      items: [
        { subCriteriaId: 1, score: 40 },
        { subCriteriaId: 2, score: 30 },
        { subCriteriaId: 3, score: 30 },
      ],
    });

    // ก่อน reopen: รอบ CLOSED อ่านได้แบบ read-only เฉพาะผลที่ตนเองเคยประเมิน [FR-EVL-14]
    const beforeReopen = await request(app.getHttpServer() as App)
      .get(`${API}/scholarship-rounds/${CLOSED_ROUND_ID}/applicants`)
      .set('Cookie', cookieFor(EVALUATOR_A_ID))
      .expect(200);
    expect(bodyOf<DataBody<unknown[]>>(beforeReopen).data).toHaveLength(1);

    const reopened = await reopen(
      app,
      CLOSED_ROUND_ID,
      ADMIN_ID,
      'เปิดรอบเพิ่มเติมเพื่อรับการประเมินรอบสอง',
    ).expect(200);

    const reopenedData = bodyOf<
      DataBody<{
        status: RoundStatus;
        openedAt: string;
        closedAt: string | null;
      }>
    >(reopened).data;
    expect(reopenedData.status).toBe(RoundStatus.OPEN);
    expect(reopenedData.closedAt).toBeNull();
    expect(new Date(reopenedData.openedAt).toISOString()).toBe(
      '2026-10-01T00:00:00.000Z',
    );

    const audit = fake.data.auditLogs.find(
      (log) => log['action'] === 'ROUND_STATUS_CHANGE',
    );
    expect(audit).toMatchObject({
      actorId: ADMIN_ID,
      roundId: CLOSED_ROUND_ID,
      detail: {
        reason: 'เปิดรอบเพิ่มเติมเพื่อรับการประเมินรอบสอง',
        previousStatus: RoundStatus.CLOSED,
      },
    });

    // Evaluator list + round detail กลับมาใช้ได้
    const list = await request(app.getHttpServer() as App)
      .get(`${API}/scholarship-rounds/${CLOSED_ROUND_ID}/applicants`)
      .set('Cookie', cookieFor(EVALUATOR_A_ID))
      .expect(200);
    expect(bodyOf<DataBody<unknown[]>>(list).data).toHaveLength(1);

    const roundDetail = await request(app.getHttpServer() as App)
      .get(`${API}/scholarship-rounds/${CLOSED_ROUND_ID}`)
      .set('Cookie', cookieFor(EVALUATOR_A_ID))
      .expect(200);
    expect(
      bodyOf<DataBody<{ status: RoundStatus }>>(roundDetail).data.status,
    ).toBe(RoundStatus.OPEN);

    // ผลที่ SUBMITTED อยู่แล้วอ่านได้และแก้ไขได้ (PATCH)
    const mine = await request(app.getHttpServer() as App)
      .get(`${API}/applicants/${CLOSED_ROUND_APPLICANT_ID}/my-evaluation`)
      .set('Cookie', cookieFor(EVALUATOR_A_ID))
      .expect(200);
    const mineData =
      bodyOf<DataBody<{ status: EvaluationStatus; canEdit: boolean }>>(
        mine,
      ).data;
    expect(mineData.status).toBe(EvaluationStatus.SUBMITTED);
    expect(mineData.canEdit).toBe(true);

    const edited = await request(app.getHttpServer() as App)
      .patch(`${API}/applicants/${CLOSED_ROUND_APPLICANT_ID}/my-evaluation`)
      .set('Cookie', cookieFor(EVALUATOR_A_ID))
      .send({
        items: [
          { subCriteriaId: 1, score: 35 },
          { subCriteriaId: 2, score: 30 },
          { subCriteriaId: 3, score: 30 },
        ],
      })
      .expect(200);
    const editedData = bodyOf<
      DataBody<{
        status: EvaluationStatus;
        totalScore: number;
        submittedAt: string;
      }>
    >(edited).data;
    expect(editedData.status).toBe(EvaluationStatus.SUBMITTED);
    expect(editedData.totalScore).toBe(95);
    expect(new Date(editedData.submittedAt).toISOString()).toBe(
      submittedAt.toISOString(),
    );

    // Evaluator B: Draft เดิมบันทึกและ submit ได้ตามปกติเมื่อรอบ OPEN
    const saved = await request(app.getHttpServer() as App)
      .put(`${API}/applicants/${CLOSED_ROUND_APPLICANT_ID}/my-evaluation`)
      .set('Cookie', cookieFor(EVALUATOR_B_ID))
      .send({
        items: [
          { subCriteriaId: 1, score: 40 },
          { subCriteriaId: 2, score: 30 },
          { subCriteriaId: 3, score: 30 },
        ],
      })
      .expect(200);
    expect(
      bodyOf<DataBody<{ status: EvaluationStatus }>>(saved).data.status,
    ).toBe(EvaluationStatus.DRAFT);

    const submitted = await request(app.getHttpServer() as App)
      .post(
        `${API}/applicants/${CLOSED_ROUND_APPLICANT_ID}/my-evaluation/submit`,
      )
      .set('Cookie', cookieFor(EVALUATOR_B_ID))
      .expect(200);
    expect(
      bodyOf<DataBody<{ status: EvaluationStatus }>>(submitted).data.status,
    ).toBe(EvaluationStatus.SUBMITTED);
  });

  it('rejects a request without a session cookie with 401', async () => {
    const res = await request(app.getHttpServer() as App)
      .post(`${API}/scholarship-rounds/${CLOSED_ROUND_ID}/reopen`)
      .send({ reason: 'ไม่มี session' })
      .expect(401);

    expect(bodyOf<ErrorBody>(res).errorCode).toBe('UNAUTHORIZED');
  });

  it('rejects EVALUATOR with 403', async () => {
    const res = await reopen(
      app,
      CLOSED_ROUND_ID,
      EVALUATOR_A_ID,
      'ไม่ควรเปิดได้',
    ).expect(403);

    expect(bodyOf<ErrorBody>(res).errorCode).toBe('FORBIDDEN');
  });

  it('rejects a non-CLOSED round with 409 INVALID_ROUND_STATUS', async () => {
    const res = await reopen(
      app,
      OPEN_ROUND_ID,
      ADMIN_ID,
      'เปิดรอบที่ยังเปิดอยู่',
    ).expect(409);

    expect(bodyOf<ErrorBody>(res).errorCode).toBe('INVALID_ROUND_STATUS');
  });

  it('blocks reopening when allocation is FINALIZED', async () => {
    const round = fake.data.rounds.find((row) => row['id'] === CLOSED_ROUND_ID);
    if (round === undefined) {
      throw new Error('seed round missing');
    }
    round['allocation'] = { status: AllocationStatus.FINALIZED };

    const res = await reopen(
      app,
      CLOSED_ROUND_ID,
      ADMIN_ID,
      'เปิดรอบหลังจัดสรรแล้ว',
    ).expect(409);

    expect(bodyOf<ErrorBody>(res).errorCode).toBe('ALLOCATION_FINALIZED');
  });

  it('rejects a blank reason with 400', async () => {
    const res = await reopen(app, CLOSED_ROUND_ID, ADMIN_ID, '   ').expect(400);

    expect(bodyOf<ErrorBody>(res).errorCode).toBe('BAD_REQUEST');
  });
});

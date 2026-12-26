import { HttpStatus } from '@nestjs/common';
import { SubCriteriaType } from '../generated/prisma/client';
import { AppException } from '../common/exceptions/app.exception';
import { EvaluationItemScoreDto } from './dto/save-my-evaluation.dto';

export interface SubCriteriaOptionRow {
  id: number;
  label: string;
  score: number;
  sortOrder: number;
}

export interface SubCriteriaRow {
  id: number;
  title: string;
  type: SubCriteriaType;
  maxScore: number | null;
  allowComment: boolean;
  sortOrder: number;
  options: SubCriteriaOptionRow[];
}

export interface DerivedOptionValue {
  score: number | null;
  optionId: number | null;
}

export function normalizeText(value: string | null | undefined): string | null {
  return value === undefined || value === '' ? null : value;
}

export function validateEvaluationItems(
  items: EvaluationItemScoreDto[],
  subCriteriaList: SubCriteriaRow[],
): Map<number, DerivedOptionValue> {
  const subCriteriaById = new Map(
    subCriteriaList.map((subCriteria) => [subCriteria.id, subCriteria]),
  );
  const derivedById = new Map<number, DerivedOptionValue>();

  for (const item of items) {
    const subCriteria = subCriteriaById.get(item.subCriteriaId);
    if (subCriteria === undefined) {
      throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
        messages: [`items: ไม่มีเกณฑ์ย่อย id ${item.subCriteriaId} ในรอบนี้`],
      });
    }

    if (
      item.comment !== undefined &&
      normalizeText(item.comment) !== null &&
      !subCriteria.allowComment
    ) {
      throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
        messages: [`items: หัวข้อ "${subCriteria.title}" ไม่เปิดรับ Comment`],
      });
    }

    if (
      item.score !== undefined &&
      item.score !== null &&
      subCriteria.type !== SubCriteriaType.SCORED
    ) {
      throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
        messages: [`items: หัวข้อ "${subCriteria.title}" ไม่มีคะแนน`],
      });
    }

    if (
      item.score !== undefined &&
      item.score !== null &&
      subCriteria.type === SubCriteriaType.SCORED
    ) {
      const score = item.score;
      const maxScore = subCriteria.maxScore;
      if (
        typeof score !== 'number' ||
        !Number.isInteger(score) ||
        score < 0 ||
        (maxScore !== null && score > maxScore)
      ) {
        throw new AppException(
          'SCORE_OUT_OF_RANGE',
          HttpStatus.UNPROCESSABLE_ENTITY,
          { max: maxScore },
        );
      }
    }

    const options = subCriteria.options;
    if (options.length > 0 && subCriteria.type === SubCriteriaType.SCORED) {
      let hintedOption: SubCriteriaOptionRow | undefined;
      if (item.optionId !== undefined && item.optionId !== null) {
        hintedOption = options.find((row) => row.id === item.optionId);
        if (hintedOption === undefined) {
          throw new AppException(
            'OPTION_MISMATCH',
            HttpStatus.UNPROCESSABLE_ENTITY,
            { subCriteriaId: item.subCriteriaId, optionId: item.optionId },
          );
        }
      }

      let resolved: DerivedOptionValue | undefined;
      if (item.score !== undefined) {
        if (item.score === null) {
          resolved = { score: null, optionId: null };
        } else {
          let optionId: number | null = null;
          if (hintedOption !== undefined) {
            optionId =
              hintedOption.score === item.score ? hintedOption.id : null;
          } else if (item.optionId === undefined) {
            const matches = options.filter((row) => row.score === item.score);
            optionId = matches.length === 1 ? matches[0].id : null;
          }
          resolved = { score: item.score, optionId };
        }
      } else if (item.optionId !== undefined) {
        resolved =
          hintedOption === undefined
            ? { score: null, optionId: null }
            : { score: hintedOption.score, optionId: hintedOption.id };
      }
      if (resolved !== undefined) {
        derivedById.set(item.subCriteriaId, resolved);
      }
    }

    if (
      item.textValue !== undefined &&
      normalizeText(item.textValue) !== null &&
      subCriteria.type !== SubCriteriaType.TEXT
    ) {
      throw new AppException('BAD_REQUEST', HttpStatus.BAD_REQUEST, {
        messages: [
          `items: หัวข้อ "${subCriteria.title}" ไม่ใช่เกณฑ์ย่อยแบบข้อความ`,
        ],
      });
    }
  }

  return derivedById;
}

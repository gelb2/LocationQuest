import { createHash } from 'node:crypto';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const kinds = new Set(['entrance-sign', 'product-price']);

export class CourseValidationError extends Error {}

export function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function id(value, field) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new CourseValidationError(field + '에 UUID가 필요합니다.');
  return value.toLowerCase();
}

function boundedInt(value, max, field) {
  if (!Number.isInteger(value) || value < 1 || value > max) throw new CourseValidationError(field + '의 범위를 확인하세요.');
  return value;
}

export function readApprovedCourse(input) {
  if (!input || !Array.isArray(input.missions) || input.missions.length < 1 || input.missions.length > 50 ||
      typeof input.areaCode !== 'string' || !input.areaCode.trim() || input.areaCode.length > 80) {
    throw new CourseValidationError('지역 코드를 입력하고 검수한 미션을 1~50개 등록하세요.');
  }
  return {
    programId: id(input.programId, 'programId'),
    runId: id(input.runId, 'runId'),
    version: boundedInt(input.version, 2147483647, 'version'),
    areaCode: input.areaCode.trim(),
    missions: input.missions.map((mission, index) => {
      const row = '미션 ' + (index + 1);
      if (!mission || !kinds.has(mission.kind)) throw new CourseValidationError(row + '의 행동 양식을 확인하세요.');
      return {
        kind: mission.kind,
        placeId: id(mission.placeId, row + ' placeId'),
        placeVersionId: id(mission.placeVersionId, row + ' placeVersionId'),
        entranceId: id(mission.entranceId, row + ' entranceId'),
        durationSeconds: boundedInt(mission.durationSeconds, 86400, row + ' durationSeconds'),
        ...(
          mission.kind === 'entrance-sign'
            ? { targetId: id(mission.targetId, row + ' targetId'), itemId: null, observationId: null }
            : { targetId: id(mission.itemId, row + ' itemId'), itemId: id(mission.itemId, row + ' itemId'),
                observationId: id(mission.observationId, row + ' observationId') }
        ),
      };
    }),
  };
}

export function formatQuest(mission, place, item) {
  if (mission.kind === 'entrance-sign') return {
    actionFamily: 'sign', criteriaFamily: 'whole', template: 'entrance-sign.ko.v1',
    action: place.name + ' ' + place.entrance + '에 있는 지정 입구 표지판 전체를 찍으세요.',
  };
  const name = item.item_name;
  const unit = item.unit;
  return {
    actionFamily: 'item-price', criteriaFamily: 'both-visible', template: 'product-price.ko.v1',
    action: place.name + '에서 ' + name + ' 상품과 ' + unit + '당 가격표가 한 사진에 보이게 찍으세요.',
  };
}

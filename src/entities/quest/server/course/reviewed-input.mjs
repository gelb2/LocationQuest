import { createHash } from 'node:crypto';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const kinds = new Set(['entrance-sign', 'product-price', 'feature']);
const templateName = /^[a-z]+\/[a-z-]+$/u;

export class CourseValidationError extends Error {}

/** Seconds stored for a mission of a course without a time limit. Every other limit is a day at most. */
export const noTimeLimit = 2147483647;

export function digest(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/** The ID of a later edition follows from the first run and the version, so the area command and the operator page find the same course. */
export const editionId = (runId, version) => createHash('sha256').update(runId + '/' + version).digest('hex')
  .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/u, '$1-$2-5$3-8$4-$5');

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
        durationSeconds: mission.durationSeconds === noTimeLimit ? noTimeLimit : boundedInt(mission.durationSeconds, 86400, row + ' durationSeconds'),
        ...(
          mission.kind === 'entrance-sign'
            ? { targetId: id(mission.targetId, row + ' targetId'), itemId: null, observationId: null }
            : mission.kind === 'feature'
              ? { targetId: id(mission.featureId, row + ' featureId'), itemId: null, observationId: null,
                  templateId: template(mission.templateId, row), templateVersion: boundedInt(mission.templateVersion, 1000, row + ' templateVersion') }
              : { targetId: id(mission.itemId, row + ' itemId'), itemId: id(mission.itemId, row + ' itemId'),
                  observationId: id(mission.observationId, row + ' observationId') }
        ),
      };
    }),
  };
}

function template(value, row) {
  if (typeof value !== 'string' || !templateName.test(value) || value.length > 60) throw new CourseValidationError(row + '의 행동 양식을 확인하세요.');
  return value;
}

/** 이 or 가, by the last syllable's final consonant. */
function subjectParticle(word) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '이' : '가';
}

/** An action template's wording with the place name and the feature value in it. The candidate list and the course use the same. */
export function templateAction(copy, placeName, value) {
  return copy.replaceAll('{장소}', placeName).replaceAll('{대상}', value).replaceAll('{조사}', subjectParticle(value));
}

function formatQuest(mission, place, item, feature) {
  if (mission.kind === 'feature') return {
    actionFamily: feature.action_family, criteriaFamily: feature.criteria_family,
    template: mission.templateId + '.ko.v' + mission.templateVersion, action: templateAction(feature.copy, place.name, feature.value),
  };
  if (mission.kind === 'entrance-sign') return {
    actionFamily: 'sign', criteriaFamily: 'whole', template: 'entrance-sign.ko.v2',
    // "안에서 정자가 보이게" says what to photograph. Any other entrance has a sign.
    action: place.name + ' ' + place.entrance + (place.entrance.endsWith('보이게') ? ' 찍으세요.' : '의 표지판 전체를 찍으세요.'),
  };
  const name = item.item_name;
  const unit = item.unit;
  return {
    actionFamily: 'item-price', criteriaFamily: 'both-visible', template: 'product-price.ko.v1',
    action: place.name + '에서 ' + name + ' 상품과 ' + unit + '당 가격표가 한 사진에 보이게 찍으세요.',
  };
}

/**
 * A mission with the wording and identity that participants and records use. `feature` is the checked feature and its template.
 * @param {any} mission
 * @param {any} place
 * @param {any} item
 * @param {{ value: string, copy: string, action_family: string, criteria_family: string } | null} [feature]
 */
export function reviewMission(mission, place, item, feature = null) {
  const wording = formatQuest(mission, place, item, feature);
  return { ...mission, place, item, ...wording, identity: [wording.actionFamily, mission.placeId, mission.targetId, wording.criteriaFamily] };
}

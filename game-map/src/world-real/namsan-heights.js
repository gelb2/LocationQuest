// AL_D010_11_20261209 · see NAMSAN-SUMMIT-CANON and verification/namsan/buildings.py.
// Use the district and A0 (all these shapes are occurrence zero) instead of a parcel join.
import vworld from './namsan-vworld.json' with { type: 'json' };
const corrections = new Map();
function include(district, numbers, floors, height, quality = 'display_estimate') {
  for (const n of numbers) corrections.set('gis_buildings/' + district + String(n).padStart(8, '0') + '0',
    { floors, heightM: height, heightQuality: quality });
}
include(11140, [
  24, 189, 308, 313, 516, 1233, 1261, 1352, 1431, 1498, 1503, 1525, 1785, 1806, 1878,
  2041, 2084, 2602, 2704, 2712, 2797, 3002, 3099, 3100, 3152, 3348, 3495, 3716, 3933, 3952,
  4213, 4232, 4295, 4515, 4517, 4628, 4731, 4786, 4792, 4892, 5108, 5140, 5222, 5327,
  5719, 5828, 5916, 6150, 6161, 6193, 6338, 6351, 6360, 6860, 6933, 7180, 7192,
  7200, 7344, 7422, 7436, 7508, 7547, 7601, 7728, 7840, 8054, 8061, 8155, 8210, 8270,
  8299, 8322, 8355, 8474, 8499, 8542, 8685, 8799, 8996, 9426, 9684, 9705, 9708, 9988, 10358,
  10366, 10411, 10458, 10661, 10726, 11317, 11354, 11383, 11492, 11900, 12020, 12055, 12226, 12628, 12700,
  12723, 12820, 13018, 13026, 13047, 13120, 13209, 13340, 13355, 13373, 13406, 13459, 13499, 13552,
  13614, 13623, 13700, 13733, 13834, 13853, 14234, 14361, 14445, 14462, 14502, 14707, 14711, 14759, 14902,
  14928, 14931, 15045, 15168, 15237, 15270, 15445, 15491, 15637, 15739, 15809, 15845, 16127, 16415,
  16462, 16647, 16723, 16808, 16815, 16827, 16879, 16957, 17052, 17090, 17177, 17303, 17335, 17350, 17424,
  17530, 17575, 17592, 17653, 17667, 17765, 17787, 17976, 18001, 18226, 18248, 18574, 18597, 18621, 18622,
  18764, 18818, 18878, 18905, 19103, 19210, 19260, 19401, 19727, 19855, 19946, 20242, 20289, 20556, 20632,
  20636, 20691, 21245,
], 1, 3.8);
include(11140, [
  1901, 6853, 7197, 8529, 10384, 11608, 15207, 15553, 19069,
], 1, 5.2);
include(11170, [
  8109, 8110, 8117, 8119, 8120, 8123, 8130, 8135, 8152, 8156, 8158, 8159, 8160, 8161, 8162,
  8163, 8292, 8297, 8316, 8331, 8342, 8350, 8362, 8363, 8416, 8426, 8439,
  8525, 8526, 8553, 8557, 8584, 8591, 8602, 8635, 8647, 8788, 8789, 8790, 8818, 8819, 8852,
  8978, 9002, 9007, 9008, 9097, 9340, 9373, 9416, 9528, 9835, 9980, 9985, 9989, 9999, 10000,
  10018, 10021, 10034, 10107, 10119, 10181, 10278, 10292, 10307, 10335, 10345, 10349, 10352, 10495, 10496,
  10644, 10738, 11022, 11035, 11867, 11882, 11920, 11948, 11982, 11991, 11992, 12003, 12007, 12008, 12009,
  12021, 12075, 12081, 12087, 12161, 12212, 12241, 12260, 12345, 12346, 12531, 12541, 12582, 12608, 12650,
  12673, 12680, 12698, 12711, 12720, 12724, 12767, 12781, 12803, 12894, 12902, 12903, 12915, 12916, 12920,
  12963, 12964, 13015, 13045, 13046, 13082, 13084, 13108, 13137, 13145, 13146, 13169, 13202, 13227, 13245,
  13285, 13291, 13295, 13296, 13304, 13308, 13311, 13326, 13343, 13350, 13353, 13358, 13395, 13436, 13441,
  13514, 14001, 14200, 14205, 14214, 14215, 14218, 14228, 14235, 14238, 14293, 14355, 14360, 30046, 30048,
  30049,
], 1, 3.8);
include(11170, [
  8165, 8327, 8612, 9055, 9343, 9356, 9357, 9358, 9360, 9371, 9616, 9940, 9949, 9986,
  12011, 13247, 14176, 14177, 14199,
], 1, 5.2);
include(11170, [
  8554, 8644,
], 2, 7, 'register_floors');
include(11170, [
  8793,
], 0, 60, 'osm_height');
include(11170, [
  9047,
], 2, 10);
include(11170, [
  9122,
], 1, 3.8, 'register_floors');
include(11170, [
  10103,
], 3, 10.2, 'register_floors');

// Matched individual NGII footprints, not the height of the entire parcel.
include(11140, [5406, 5465, 5641, 6007, 7933, 9445, 11360, 16585, 19197, 20130], 2, 7, 'ngii_floors');
include(11140, [926, 8229, 12947], 4, 13.4, 'ngii_floors');
include(11170, [8255, 8262, 8295, 8317, 8343, 8398, 8527, 8528], 2, 7, 'ngii_floors');
include(11140, [4310, 15584], 3, 10.2, 'ngii_floors');
include(11170, [8727, 8798, 8805, 13889], 3, 10.2, 'ngii_floors');
include(11170, [8808], 4, 13.4, 'ngii_floors');
include(11140, [1205, 9348], 5, 16.6, 'ngii_floors');
include(11170, [8210], 5, 16.6, 'ngii_floors');

// The two footprints on 회현동1가 115 have the same parcel but distinct register entries.
// VWorld A25 나동, A26 1, A16 7.7. Do not transfer another block's height by area.
corrections.set('gis_buildings/11140000212740', { floors: 1, heightM: 7.7, heightQuality: 'register_height' });
include(11140, [21273], 1, 7.7, 'register_height');

// Tall floors in the Namsan core with both height and storey count in the register.
const tallFloors = new Set([
  ...[
    195, 738, 1673, 2020, 2298, 2581, 3778, 4403, 5483, 6998,
    9876, 10403, 10975, 10976, 11041, 11384, 13575, 15097, 15591, 16908,
    17097, 19274, 19978, 20648, 21154, 21273, 21274, 21275, 21398,
  ].map(n => 'gis_buildings/11140' + String(n).padStart(8, '0') + '0'),
  ...[
    8450, 9073, 9074, 9085, 9333, 9436, 9478, 9942, 10442, 10728,
    10908, 10995, 11101, 11202, 12053, 12138, 12180, 12195, 12357, 12367,
    12386, 12428, 12442, 12455, 12475, 12502, 12508, 13111, 13511,
  ].map(n => 'gis_buildings/11170' + String(n).padStart(8, '0') + '0'),
]);

// The source row carries its own parcel, storeys and height (A2, A26, A16).
// Preserve those storeys even when the display grid would infer a different count.
for (const [id, [, floors, heightM]] of Object.entries(vworld)) {
  corrections.set('gis_buildings/' + id, { floors, heightM, heightQuality: 'register_height', registeredStoreys: true, vworldTop: true });
}

export function applyNamsanHeights(buildings) {
  for (const item of buildings) {
    const correction = corrections.get(item.sourceId);
    if (correction && (item.heightQuality === 'register_height' || item.heightQuality === 'register_floors' ||
        (item.heightQuality === 'display_estimate' && ['register_height', 'ngii_floors'].includes(correction.heightQuality))))
      Object.assign(item, correction);
    if (item.sourceId === 'gis_buildings/11170000138890' && item.heightQuality === 'ngii_floors') {
      item.role = 'apartments';
      item.use = '공동주택';
      item.name = '중앙하이츠빌라 A동';
    }
    if (item.sourceId === 'gis_buildings/11170000082100' && item.heightQuality === 'ngii_floors') {
      item.roof = 'flat';
      item.role = 'apartments';
      item.use = '공동주택';
      item.name = '삼원빌라 A동';
      delete item.structure;
      delete item.year;
    }
    if (item.heightQuality === 'ngii_floors' && ['gis_buildings/11170000088080',
        'gis_buildings/11140000012050', 'gis_buildings/11140000093480'].includes(item.sourceId)) {
      item.role = 'school';
      item.use = '교육연구시설';
      item.name = item.sourceId === 'gis_buildings/11170000088080' ? '후암초등학교' : '숭의초등학교';
    }
    if (item.heightQuality === 'register_height' && tallFloors.has(item.sourceId)) item.registeredStoreys = true;
  }
}

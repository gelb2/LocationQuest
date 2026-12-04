"""Reduce the national shop list to the tenants of each building in one region."""
from collections import defaultdict
import re

SURNAMES = "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예봉사부"
GIVEN = "건경관광구국권규근금기길남다대덕도동라란래련렬령로리린림만명모무문미민백범병보복봉빈상서석선설섭성세소솔송수숙순승시식신아안애연열영예오옥완용우욱운웅원월유윤율은의이인일자재정제조종주준중지진찬창채천철춘충태택필하학한해향혁현형혜호홍화환효후훈흥희익엽업갑곤균걸겸"
OFFICES = "세무|법무|변호|노무|회계|건축|공인|한의|의원|내과|외과|치과|이비인후|안과|피부|약국|헤어|미용|뷰티|공방|사진|음악|미술|피아노|수학|영어|국어|논술|학원|교습|과외|태권|한복|철학|작명"
# A sign never shows a person's name. A shop whose name could hold one goes without its sign.
PERSON = re.compile(f"^[{SURNAMES}][{GIVEN}][{GIVEN}]|[{SURNAMES}][{GIVEN}][{GIVEN}]({OFFICES})|^[{SURNAMES}][가-힣]{{2}}($|{OFFICES}|실용|갤러리|부동산)")


def storey(value):
    text = (value or "").strip()
    if not text:
        return 1
    return int(text) if text.isdigit() and 0 < int(text) < 60 else None


def tenants(shops, bbox, homes):
    """Shops by building. `homes` are the parcels that hold nothing but homes: they carry no sign."""
    west, south, east, north = bbox
    buildings = defaultdict(list)
    for shop in shops:
        key = shop["건물관리번호"]
        if key and key[:19] not in homes and west < float(shop["경도"]) < east and south < float(shop["위도"]) < north and storey(shop["층정보"]):
            buildings[key].append(shop)
    features = []
    for key, rows in sorted(buildings.items()):
        named = sorted({(storey(row["층정보"]), row["상호명"].strip(), row["상권업종중분류명"]) for row in rows if not PERSON.search(row["상호명"].strip())})
        if named:
            features.append({"type": "Feature", "id": key, "properties": {"highestTenant": max(storey(row["층정보"]) for row in rows), "shops": [list(row) for row in named]},
                             "geometry": {"type": "Point", "coordinates": [round(float(rows[0][axis]), 7) for axis in ("경도", "위도")]}})
    return features

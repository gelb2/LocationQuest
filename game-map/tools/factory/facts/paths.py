"""Where the raw files and the outputs of the facts step live. Raw files are read only."""
import os
from pathlib import Path

CACHE = Path(os.environ.get("FACTORY_CACHE", os.path.expanduser("~/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache")))
SEOUL = CACHE / "seoul"
OUT = Path(os.environ.get("FACTORY_FACTS_OUT", SEOUL / "factory" / "facts"))
GAME_MAP = Path(__file__).resolve().parents[3]
TILES = GAME_MAP / "public" / "cities" / "seoul" / "tiles"
GEOGRAPHY = GAME_MAP / "tools" / "geography"

VWORLD = SEOUL / "vworld" / "AL_D010_11_20261209"
VWORLD_EDITION = "AL_D010_11_20261209"
PARCELS = SEOUL / "vworld" / "LSMD_CONT_LDREG_11_202612"  # 연속지적도 서울 2026-12: 지금 있는 필지
REGISTER_MAIN = SEOUL / "seoul-open" / "OA-22424" / "서울시 건축물대장 표제부.csv"
REGISTER_OVERVIEW = SEOUL / "seoul-open" / "OA-22422" / "서울시 건축물대장 기본개요.csv"
NGII_BUILDING = next(iter((SEOUL / "ngii" / "continuous-5000-2024").glob("*N3A_B0010000.zip")), None)
OSM = SEOUL / "osm" / "seoul-261211.osm.pbf"
SHOPS = SEOUL / "public-data" / "15083033.bin"
ENTRANCE_WALK = SEOUL / "seoul-open" / "OA-21699" / "서울시 보행자 출입구 정보(공간파일).zip"
ENTRANCE_CAR = SEOUL / "seoul-open" / "OA-21700" / "서울시 차량 출입구 정보(공간파일).zip"
FACILITY = SEOUL / "seoul-open" / "OA-21698" / "서울시 시설물 정보(공간파일).zip"
CULTURE = SEOUL / "seoul-open" / "OA-15487" / "서울시 문화공간 정보.csv"
NIGHT = SEOUL / "seoul-open" / "OA-22579" / "서울시 야경명소 정보.csv"
STATIONS = SEOUL / "seoul-open" / "OA-21232" / "서울시 역사마스터 정보.csv"
PLANNING = SEOUL / "seoul-open" / "OA-20961" / "534_UQ155_도시계획시설(공공문화체육시설)_202609.zip"
HERITAGE = SEOUL / "seoul-open" / "OA-21137" / "544_CUL211_문화재지정구역_202609.zip"
HERITAGE_LINE = SEOUL / "seoul-open" / "OA-21138" / "545_CUL210_문화재지정구역(선형)_202609.zip"
ENTRANCE_DEFS = SEOUL / "seoul-open" / "OA-21699" / "출입구 관련 세부정의서.hwpx"
OSM_KOREA = SEOUL / "osm" / "south-korea-261211.osm.pbf"
STANDARD = SEOUL / "standard"
AERIAL_PRESENCE = SEOUL / "factory" / "sources" / "roofs" / "demolish-cheongnyangni.ndjson.gz"  # sources: is a roof standing there (label roof / gone / unknown)
AERIAL_PRESENCE_DIR = SEOUL / "factory" / "sources" / "roofs"  # demolish-<zone>.ndjson.gz files
AERIAL_EYES_DIR = OUT  # aerial-eyes-<zone>.ndjson: a person-style look at the aerial picture, one verdict per building (없음, 공사장, 다른 건물, 있음, 모름)

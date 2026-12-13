"""Write the ground-floor shop names of 동대문's three markets from the shop list (data.go.kr 15083033) for their sign boards.

Usage: dongdaemun_shops.py <15083033 zip>
Keeps the rows whose 건물명 names the market and whose 층정보 is the first floor or empty, in 상가업소번호 order,
and writes game-map/src/world-real/dongdaemun-shops.js. A market with fewer names than signs fills the rest with its trades' names."""
import json
import sys
from pathlib import Path

from collect_shops import rows

ROOT = Path(__file__).resolve().parents[3]
MARKETS = {"평화시장": ("평화시장",), "동대문종합시장": ("동대문종합시장", "대문종합시장"), "광장시장": ("광장시장",)}
BOX = [126.996, 37.567, 127.010, 37.5715]

if __name__ == "__main__":
    found = {market: [] for market in MARKETS}
    for row in rows(Path(sys.argv[1]), "서울", "", BOX):
        building = row["건물명"]
        for market, names in MARKETS.items():
            if any(building.endswith(name) for name in names) and "방산" not in building and row["층정보"] in ("", "1"):
                found[market].append(row)
    shops = {market: [row["상호명"] for row in sorted(kept, key=lambda row: row["상가업소번호"])] for market, kept in found.items()}
    trade = lambda name: name.replace(" 소매업", "").replace(" 전문", "").replace("그 외 ", "").replace("기타 ", "").replace("/", "·").strip()
    trades = {market: sorted({trade(row["상권업종소분류명"]) for row in kept} - {"", "부동산 중개·대리업"}) for market, kept in found.items()}
    head = "// Written by game-map/tools/geography/dongdaemun_shops.py from the shop list data.go.kr 15083033 (2026-09-30, 이용허락범위 제한 없음).\n"
    body = f"/** Each market's ground-floor shop names, then its trades for the signs past the names. */\nexport const marketShops = {json.dumps(shops, ensure_ascii=False, indent=1)};\nexport const marketTrades = {json.dumps(trades, ensure_ascii=False, indent=1)};\n"
    (ROOT / "game-map/src/world-real/dongdaemun-shops.js").write_text(head + body)
    print({market: len(names) for market, names in shops.items()})

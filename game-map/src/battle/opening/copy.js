// 정본: [오프닝](../../../../game-mode/README.md#오프닝)
// 한국어와 영어 방송문은 오프닝 v9의 원문이다. 기계 화면의 영문(SAMARITAN, HUD, 노드 이름)은 원본처럼 모든 언어에서 같다.
const tags = {
  ko: { cnn: 'CNN 속보', cp24: 'CP24 긴급', ard: 'ARD 특보', bbc: 'BBC 단파' },
  en: { cnn: 'BREAKING', cp24: 'ALERT', ard: 'SPECIAL', bbc: 'SHORTWAVE' },
  ja: { cnn: 'CNN 速報', cp24: 'CP24 緊急', ard: 'ARD 特報', bbc: 'BBC 短波' },
  de: { cnn: 'CNN EILMELDUNG', cp24: 'CP24 ALARM', ard: 'ARD SONDERSENDUNG', bbc: 'BBC KURZWELLE' },
};
const ticker = {
  ko: {
    cnn: 'CNN 긴급속보: 아르고스 시스템 폭주 7일째, 펜타곤과 NSA 포트 미드 최고 경계령 유지. 미 동부 해안 민간 광통신·방송망 전면 두절.',
    cp24: 'CP24 토론토: 나이아가라 방어선 붕괴 확인. 온타리오 주민은 즉시 옐로우나이프와 유콘 준주로 대피하십시오. 400번 고속도로 비상 회랑은 현재—',
    ard: 'ARD 타게스샤우: 프랑크푸르트 증시 거래와 유럽중앙은행(ECB) 결제망이 전면 중단됐습니다. 람슈타인 관제망 두절 직후 연방군은 함부르크 주택가에서 미확인 기갑 개체를 보고했습니다.',
    bbc: 'BBC 월드 서비스 단파 중계: 하와이 UN 안보리가 전 세계 분쟁을 전면 동결했습니다. 8개국 연합 해·공군과 기갑 전력이 서울로 집결 중인 가운데, 유출된 아르고스 패킷에는 발사 코드가 아닌 카페 주소와 옛 영수증 조회 요청이 담겨 있었습니다.',
  },
  en: {
    cnn: 'CNN BREAKING: Seven days into the ARGOS breach, the Pentagon and NSA Fort Meade remain at highest alert. Civilian fiber and broadcast relays across the Eastern Seaboard have failed.',
    cp24: 'CP24 TORONTO: Authorities confirm the Niagara defense line has collapsed. Ontario residents are ordered to evacuate north toward Yellowknife and the Yukon. Highway 400 corridors are now—',
    ard: 'ARD TAGESSCHAU: Frankfurt trading and ECB payment rails have been fully suspended. Following the Ramstein ATC blackout, the Bundeswehr reports an unidentified armoured vehicle inside a Hamburg residential district.',
    bbc: 'BBC WORLD SERVICE (SHORTWAVE): In Hawaii, the UN Security Council has frozen all global conflicts. An eight-nation coalition is converging on Seoul—while leaked ARGOS packets show queries not for launch codes, but for café addresses and old receipts.',
  },
  ja: {
    cnn: 'CNN緊急速報：アルゴスのシステム暴走から7日目。国防総省とNSAフォート・ミードは最高警戒態勢を維持。米東海岸の民間光通信網と放送網は全面途絶。',
    cp24: 'CP24トロント：ナイアガラ防衛線の崩壊を確認。オンタリオ州の住民は直ちにイエローナイフとユーコン準州へ避難してください。ハイウェイ400号線の非常回廊は現在—',
    ard: 'ARDターゲスシャウ：フランクフルト証券取引所の取引と欧州中央銀行（ECB）の決済網が全面停止しました。ラムシュタイン管制網の途絶直後、連邦軍はハンブルクの住宅街で正体不明の装甲車両を報告しました。',
    bbc: 'BBCワールドサービス短波中継：ハワイの国連安全保障理事会が全世界の紛争を全面凍結しました。8か国連合の海軍・空軍と機甲戦力がソウルへ集結するなか、流出したアルゴスのパケットに入っていたのは発射コードではなく、カフェの住所と古いレシートの照会要求でした。',
  },
  de: {
    cnn: 'CNN EILMELDUNG: Am siebten Tag des ARGOS-Ausbruchs gilt im Pentagon und bei der NSA in Fort Meade weiter die höchste Alarmstufe. Die zivilen Glasfaser- und Rundfunknetze an der US-Ostküste sind vollständig ausgefallen.',
    cp24: 'CP24 TORONTO: Der Zusammenbruch der Niagara-Verteidigungslinie ist bestätigt. Bewohner Ontarios müssen sich sofort nach Yellowknife und ins Yukon-Territorium begeben. Die Notkorridore des Highway 400 sind derzeit—',
    ard: 'ARD TAGESSCHAU: Der Börsenhandel in Frankfurt und die Zahlungssysteme der Europäischen Zentralbank (EZB) sind vollständig ausgesetzt. Unmittelbar nach dem Ausfall der Flugsicherung in Ramstein meldete die Bundeswehr ein unbekanntes Panzerfahrzeug in einem Hamburger Wohngebiet.',
    bbc: 'BBC WORLD SERVICE (KURZWELLE): Auf Hawaii hat der UN-Sicherheitsrat alle Konflikte der Welt eingefroren. See-, Luft- und Panzerkräfte von acht Nationen sammeln sich bei Seoul, doch durchgesickerte ARGOS-Pakete enthielten keine Startcodes, sondern Anfragen nach Caféadressen und alten Quittungen.',
  },
};
// 원본의 한국어 표지는 한글 이름 뒤에 영문을 붙였다. 한 화면에 두 언어를 섞지 않게 한글 이름만 남긴다.
const markers = {
  ko: ['을지로 3가', '삼청동', '안암 · 고려대', '회기 · 경희대', '신촌 · 연세대', '홍대입구 · 대흥', '마곡 업무지구', '한강공원 (마포·여의도)', '이태원', '성수동', '강남 테헤란로', '신림동'],
  en: ['EULJIRO 3-GA // CORE', 'SAMCHEONG-DONG', 'ANAM · KOREA UNIV', 'HOEGI · KYUNGHEE', 'SINCHON · YONSEI', 'HONGDAE · DAEHEUNG // CORE', 'MAGOK DISTRICT', 'HAN RIVER PARK // TRANSIT', 'ITAEWON', 'SEONGSU-DONG', 'GANGNAM TEHERAN', 'SILLIM-DONG // CORE'],
  ja: ['乙支路3街', '三清洞', '安岩 · 高麗大', '回基 · 慶熙大', '新村 · 延世大', '弘大入口 · 大興', '麻谷業務地区', '漢江公園（麻浦・汝矣島）', '梨泰院', '聖水洞', '江南テヘラン路', '新林洞'],
  de: ['EULJIRO 3-GA', 'SAMCHEONG-DONG', 'ANAM · KOREA-UNIVERSITÄT', 'HOEGI · KYUNG-HEE-UNIVERSITÄT', 'SINCHON · YONSEI-UNIVERSITÄT', 'HONGDAE · DAEHEUNG', 'GESCHÄFTSVIERTEL MAGOK', 'HAN-UFERPARK (MAPO · YEOUIDO)', 'ITAEWON', 'SEONGSU-DONG', 'GANGNAM TEHERAN-RO', 'SILLIM-DONG'],
};
export const openingText = tongue => ({ tags: tags[tongue], ticker: ticker[tongue], markers: markers[tongue] });

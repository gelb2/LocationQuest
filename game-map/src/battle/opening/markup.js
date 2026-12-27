// 정본: [오프닝](../../../../game-mode/README.md#오프닝)
// 제미니가 만든 오프닝 v9의 화면 구성. 인라인 스타일만 opening.css 로 옮겼다.
export const markup = `
<div id="stage">
  <div id="prog"></div>
  <div id="bg-pentagon"      class="bg-frame"></div>
  <div id="bg-na-thermal"    class="bg-frame"></div>
  <div id="bg-niagara"       class="bg-frame"></div>
  <div id="bg-ard-frankfurt" class="bg-frame"></div>
  <div id="bg-ard-ramstein"  class="bg-frame"></div>
  <div id="bg-bbc-london"    class="bg-frame"></div>
  <div id="bg-bbc-fleet"     class="bg-frame"></div>
  <div id="bg-bbc-fighters"  class="bg-frame"></div>
  <div id="bg-bbc-tanks"     class="bg-frame"></div>
  <div id="bg-seoul"         class="bg-frame"></div>
  <canvas id="fx-canvas"></canvas>
  <div class="vignette"></div>
  <!-- SMPTE Signal Loss Screen -->
  <div id="smpte">
    <div class="smpte-bars">
      <div></div>
      <div></div>
      <div></div>
      <div></div>
      <div></div>
      <div></div>
      <div></div>
    </div>
    <div class="smpte-overlay">
      <div class="smpte-box">
        <strong>NO CARRIER // SIGNAL LOST</strong>
        <span>CP24 TORONTO · CARRIER TERMINATED (1000 Hz)</span>
      </div>
    </div>
  </div>
  <!-- Wall-Street Style Live Node Collapse Panel -->
  <div id="node-panel">
    <div class="np-head" id="np-head">INFRASTRUCTURE // LIVE FEED</div>
    <div id="np-rows"></div>
  </div>
  <div id="seoul-markers">
    <div class="marker core" data-idx="0" data-ko="을지로 3가 // CORE" data-en="EULJIRO 3-GA // CORE"><div class="marker-ring"></div><div class="marker-label">EULJIRO 3-GA // CORE</div></div>
    <div class="marker" data-idx="1" data-ko="삼청동 // JONGNO" data-en="SAMCHEONG-DONG"><div class="marker-ring"></div><div class="marker-label">SAMCHEONG-DONG</div></div>
    <div class="marker" data-idx="2" data-ko="안암 · 고려대" data-en="ANAM · KOREA UNIV"><div class="marker-ring"></div><div class="marker-label">ANAM · KOREA UNIV</div></div>
    <div class="marker" data-idx="3" data-ko="회기 · 경희대" data-en="HOEGI · KYUNGHEE"><div class="marker-ring"></div><div class="marker-label">HOEGI · KYUNGHEE</div></div>
    <div class="marker" data-idx="4" data-ko="신촌 · 연세대" data-en="SINCHON · YONSEI"><div class="marker-ring"></div><div class="marker-label">SINCHON · YONSEI</div></div>
    <div class="marker core" data-idx="5" data-ko="홍대입구 · 대흥 // CORE" data-en="HONGDAE · DAEHEUNG // CORE"><div class="marker-ring"></div><div class="marker-label">HONGDAE · DAEHEUNG // CORE</div></div>
    <div class="marker" data-idx="6" data-ko="마곡 업무지구" data-en="MAGOK DISTRICT"><div class="marker-ring"></div><div class="marker-label">MAGOK DISTRICT</div></div>
    <div class="marker" data-idx="7" data-ko="한강공원 (마포·여의도)" data-en="HAN RIVER PARK // TRANSIT"><div class="marker-ring"></div><div class="marker-label">HAN RIVER PARK // TRANSIT</div></div>
    <div class="marker" data-idx="8" data-ko="이태원 // YONGSAN" data-en="ITAEWON"><div class="marker-ring"></div><div class="marker-label">ITAEWON</div></div>
    <div class="marker" data-idx="9" data-ko="성수동 // SEONGDONG" data-en="SEONGSU-DONG"><div class="marker-ring"></div><div class="marker-label">SEONGSU-DONG</div></div>
    <div class="marker" data-idx="10" data-ko="강남 테헤란로" data-en="GANGNAM TEHERAN"><div class="marker-ring"></div><div class="marker-label">GANGNAM TEHERAN</div></div>
    <div class="marker core" data-idx="11" data-ko="신림동 // CORE" data-en="SILLIM-DONG // CORE"><div class="marker-ring"></div><div class="marker-label">SILLIM-DONG // CORE</div></div>
  </div>
  <div id="hud-top">
    <div class="hud-badge"><span class="rec-dot"></span><span id="hud-ch">CNN // WASHINGTON</span></div>
    <div class="hud-coords" id="hud-coords">38.8719° N  77.0563° W<br/>CARRIER: LOCKED</div>
  </div>
  <div id="samaritan" class="dark">
    <div class="sam-word" id="sam-word"></div>
    <div class="sam-line"></div>
    <div class="sam-tri"></div>
    <div class="sam-sub" id="sam-sub"></div>
  </div>
  <div id="ticker-wrap">
    <div class="ticker-head">
      <span class="ticker-tag" id="tk-tag">BREAKING</span>
      <span id="tk-ch">CNN · EMERGENCY RELAY</span>
    </div>
    <div class="ticker-body" id="tk-body"></div>
  </div>
  <div id="end-card">
    <div class="end-title">LOCATIONQUEST</div>
    <div class="end-sub">TARGET CONFIRMED // SEOUL METROPOLITAN AREA</div>
  </div>
</div>
`;

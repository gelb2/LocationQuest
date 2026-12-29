// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
// 제미니가 만든 오프닝 v9의 화면 구성. 인라인 스타일은 opening.css 로, 서울 표지의 이름은 copy.js 로 옮겼다. 마지막 제목은 앱의 이름이다(scripts/app-name.mjs).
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
    <div class="marker core" data-idx="0"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="1"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="2"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="3"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="4"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker core" data-idx="5"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="6"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="7"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="8"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="9"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker" data-idx="10"><div class="marker-ring"></div><div class="marker-label"></div></div>
    <div class="marker core" data-idx="11"><div class="marker-ring"></div><div class="marker-label"></div></div>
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
    <canvas id="ticker-chart" width="286" height="104" aria-hidden="true"></canvas>
    <div class="ticker-copy">
      <div class="ticker-head">
        <span class="ticker-tag" id="tk-tag">BREAKING</span>
        <span id="tk-ch">CNN · EMERGENCY RELAY</span>
      </div>
      <div class="ticker-body" id="tk-body"></div>
    </div>
  </div>
  <div id="end-card">
    <div class="end-title">ARGOS: SEOUL BREACH</div>
    <div class="end-sub">TARGET CONFIRMED // SEOUL METROPOLITAN AREA</div>
  </div>
</div>
`;

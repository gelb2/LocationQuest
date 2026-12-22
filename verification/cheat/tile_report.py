"""정본: design/BATTLE-CANON.md. 조각을 찾아 카메라 위치와 실제 사진을 함께 확인한다."""
from html import escape


def seoul_gallery(tiles):
    parts = ['''<section id="seoul"><h2>서울 지도</h2>
<p>전투를 멈추고 카메라를 옮겨 조각 중앙을 찍었습니다. 사진 안의 지명과 남은 거리는 멈춘 시점의 주행 안내입니다.
사진 아래에 촬영한 조각의 중심과 그 안에 50m 칸의 중심이 있는 동을 표시합니다.
차도와 보행로 값은 조각 전체의 길 그림에서 읽은 픽셀 수입니다. 도로면 누락과 실물 일치는 별도로 확인합니다.</p>
<style>#seoul label{display:block;margin:1em 0}#seoul input{padding:.5em;font:inherit;max-width:90%}
#seoul output{margin-left:.75em}#seoul figure{width:320px}#seoul figure[hidden]{display:none}
#seoul small{display:block;color:#c5d9dc}#seoul img{height:auto}</style>
<label>동 이름 또는 조각 번호 <input type="search" id="find-tile" placeholder="중림동" autocomplete="off">
<output for="find-tile"></output></label>''']
    for tile in tiles:
        key, aim = escape(tile['key']), tile.get('aim')
        location, names = '중심 미측정', ''
        if aim:
            location = '중심 ' + escape(aim['center'] or '동 경계 밖')
            names = ' · '.join(escape(name) for name in aim['dongs'])
        parts.append(f'<figure data-name="{key} {location} {names}"><a href="seoul/{key}.jpg">'
                     f'<img loading="lazy" width="320" height="200" alt="{key} · {location}" src="seoul/{key}.jpg"></a>'
                     f'<figcaption><b>{key} · {location}</b><small>{names}</small>'
                     f'<small>건물 {tile["buildings"]} · 외벽 설정 {tile["facade"]} · 보존 {tile["kept"]} · '
                     f'차도 {tile["plan"]["carriageway"]:,}px · 보행로 {tile["plan"]["pavement"]:,}px</small>'
                     f'<small>길 그림에 쓰는 중심선 · 차도 {tile["motorLines"]}개 · 보행로 {tile["walkLines"]}개</small></figcaption></figure>')
    parts.append('''</section><script>
{
  const input=document.querySelector('#find-tile'), count=document.querySelector('#seoul output');
  const shots=document.querySelectorAll('#seoul figure');
  function find(){
    const q=input.value.trim().normalize();
    let visible=0;
    for(const shot of shots){
      shot.hidden=!shot.dataset.name.normalize().includes(q);
      if(!shot.hidden) visible++;
    }
    count.textContent=visible+' / '+shots.length+'조각';
  }
  input.addEventListener('input',find);
  find();
}
</script>''')
    return ''.join(parts)

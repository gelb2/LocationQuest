// 정본: [주행 입력](../../../design/BATTLE-CANON.md#주행-입력과-길-막힘)
// 글자를 적거나 제 키를 쓰는 칸. 여기에 초점이 있으면 게임은 키를 듣지 않는다. 막대와 단추는 아니다.
const fields = 'textarea, select, iframe, [contenteditable]:not([contenteditable=false]), input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit])';

export const typing = target => Boolean(target?.matches?.(fields));

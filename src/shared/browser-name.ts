const names: [RegExp, string, 'in-app'?][] = [
  [/KAKAOTALK/iu, '카카오톡', 'in-app'], [/NAVER\(/u, '네이버', 'in-app'], [/Instagram/u, '인스타그램', 'in-app'],
  [/FBAN|FBAV/u, '페이스북', 'in-app'], [/ Line\//u, '라인', 'in-app'], [/; wv\)/u, '앱 안의 브라우저', 'in-app'],
  [/SamsungBrowser/u, '삼성 인터넷'], [/Edg/u, 'Edge'], [/Firefox|FxiOS/u, 'Firefox'], [/Chrome|CriOS/u, 'Chrome'], [/Safari/u, 'Safari'],
]

/** One of a few fixed names, so it does not single out a device. */
export function browserName(agent: string) {
  const system = /iPhone|iPad/u.test(agent) ? 'iPhone' : /Android/u.test(agent) ? 'Android' : 'PC'
  // A home screen icon on an iPhone sends no browser name.
  const [, name, inApp] = names.find(([mark]) => mark.test(agent)) ?? [null, '이름 없는 브라우저']
  return { name: system + ' ' + name, inApp: inApp !== undefined }
}

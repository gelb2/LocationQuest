// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
/** Thin-line icons on a 24-point grid, 1.5 stroke, drawn in the text colour. The frozen game keeps its pixel icons (Icon.tsx). */
const lines = {
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  pin: 'M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  out: 'M14 4h5v16h-5M10 16l4-4-4-4M14 12H4',
} satisfies Record<string, string>

export type LineIconName = keyof typeof lines

export function LineIcon({ name, size = 20 }: { name: LineIconName; size?: number }) {
  return <svg className="line-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d={lines[name]} /></svg>
}

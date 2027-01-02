// 정본: [단독 도메인의 경로 차단](../INFRASTRUCTURE-MIGRATION-CANON.md#단독-도메인의-경로-차단)
import { battlePage, explorePage, homePage, mapPage } from '../src/shared/server/map-entry.mjs'

const closed = /^\/(?:admin|login|signup|account|access|connect|mcp|game-mode|api\/(?:admin|session|local-session|oauth)|\.well-known\/oauth-[^/]+)(?:[/.]|$)/u
const screens = new Set(['/', '/game-map', mapPage, homePage, explorePage, battlePage])

/** The path as the app could read it: decoded, single slashes, no last slash, lower case. */
function plain(pathname) {
  try { return decodeURIComponent(pathname).replace(/[\\/]+/gu, '/').replace(/(.)\/$/u, '$1').toLowerCase() }
  catch { return undefined }
}

/** On a one-mode host: 'closed' is a 404, 'home' goes to this host's first screen, undefined passes. */
export function standaloneBlock(mode, { pathname, searchParams }) {
  const path = plain(pathname)
  if (path === undefined || closed.test(path)) return 'closed'
  if (path === (mode === 'explore' ? battlePage : explorePage)) return 'home'
  if (mode === 'explore' && screens.has(path) && (searchParams.has('battle') || searchParams.has('operation'))) return 'home'
}

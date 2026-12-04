import { execFileSync } from 'node:child_process'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const relation = 'delegate_permission/common.handle_all_urls'

function readOrigin(value) {
  const parsed = new URL(value)
  if (parsed.protocol !== 'https:' || parsed.port || parsed.origin !== value || !parsed.hostname.includes('.')) {
    throw new Error('APK의 공개 HTTPS 출처를 경로와 포트 없이 지정하세요.')
  }
  return parsed
}

async function chooseBuildTools() {
  const fixed = process.env.LOCATIONQUEST_ANDROID_BUILD_TOOLS
  if (fixed) return fixed
  const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk')
  const location = join(sdk, 'build-tools')
  const versions = (await readdir(location, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && /^\d+\.\d+\.\d+$/u.test(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
  if (!versions[0]) throw new Error('Android SDK Build Tools를 찾을 수 없습니다.')
  return join(location, versions[0])
}

function linkedFilters(manifest) {
  const filters = []
  let current, indent
  for (const line of manifest.split('\n')) {
    const node = /^( +)E: ([\w-]+)/u.exec(line)
    if (node && indent !== undefined && node[1].length <= indent) {
      filters.push(current)
      current = indent = undefined
    }
    if (node?.[2] === 'intent-filter') {
      indent = node[1].length
      current = []
    }
    current?.push(line)
  }
  if (current) filters.push(current)
  return filters.map(rows => rows.join('\n'))
}

function ensureMatchingApk(packageName, origin, output) {
  const pkg = output.badging.match(/^package: name='([^']+)'/mu)?.[1]
  if (pkg !== packageName) throw new Error('입력한 패키지 이름과 서명 APK가 다릅니다.')
  const launch = output.manifest.includes('android.support.customtabs.trusted.DEFAULT_URL') &&
    output.manifest.includes('"' + origin.origin + '/"')
  const claimed = linkedFilters(output.manifest).some(filter =>
    /android:autoVerify[^\n]*=(?:true|0xffffffff)\b/u.test(filter) &&
    filter.includes('android.intent.action.VIEW') && filter.includes('android.intent.category.BROWSABLE') &&
    filter.includes('android.intent.category.DEFAULT') &&
    filter.split('\n').some(line => line.includes('android:scheme') && line.includes('"https"')) &&
    filter.split('\n').some(line => line.includes('android:host') && line.includes('"' + origin.hostname + '"')),
  )
  const declaration = /string\/game_asset_statements[^\n]*\n([^\n]*)/u.exec(output.resources)?.[1]
  if (!launch || !claimed || !declaration?.includes(origin.origin) || !declaration.includes(relation)) {
    throw new Error('APK 시작 주소, 자동 검증 필터 또는 웹 연결 선언이 입력한 출처와 다릅니다.')
  }
}

function signingDigest(report) {
  const digests = new Set()
  for (const [, fingerprint] of report.matchAll(/^(?:Signer #\d+ |V[1-4](?:\.\d+)? Signer(?: #\d+)?: )certificate SHA-256 digest: ([a-f0-9]{64})$/gimu)) {
    digests.add(fingerprint.toUpperCase())
  }
  if (digests.size !== 1) throw new Error('서명된 단일 인증서 APK가 필요합니다.')
  return [...digests][0].match(/../gu).join(':')
}

async function main() {
  const [apk, packageName, inputOrigin, destination, ...extra] = process.argv.slice(2)
  if (!apk || !packageName || !inputOrigin || !destination || extra.length) {
    throw new Error('사용법: node scripts/prepare-android-app-links.mjs APK 패키지 HTTPS출처 출력파일')
  }
  const origin = readOrigin(inputOrigin)
  const buildTools = await chooseBuildTools()
  const run = (command, args) => execFileSync(join(buildTools, command), args, {
    encoding: 'utf8', timeout: 20_000, maxBuffer: 8_000_000, stdio: ['ignore', 'pipe', 'ignore'],
  })
  const fingerprint = signingDigest(run('apksigner', ['verify', '--print-certs', apk]))
  ensureMatchingApk(packageName, origin, {
    badging: run('aapt2', ['dump', 'badging', apk]),
    manifest: run('aapt2', ['dump', 'xmltree', '--file', 'AndroidManifest.xml', apk]),
    resources: run('aapt2', ['dump', 'resources', apk]),
  })
  const statements = [{
    relation: [relation],
    target: { namespace: 'android_app', package_name: packageName, sha256_cert_fingerprints: [fingerprint] },
  }]
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, JSON.stringify(statements, null, 2) + '\n', { flag: 'wx' })
  console.log(JSON.stringify({ packageName, origin: origin.origin, fingerprint, destination }))
}

try {
  await main()
} catch (error) {
  console.error(error.code === 'EEXIST' ? '출력 파일이 이미 있습니다.' : error.message)
  process.exitCode = 1
}

// 정본: [서명과 도메인 대조](../ANDROID-DELIVERY-CANON.md#서명과-도메인-대조)
// 두 한 모드 도메인의 /.well-known/assetlinks.json. 두 도메인이 정적 폴더 하나를 함께 쓰므로 워커가 도메인마다 답한다.
import { appVariant } from '../scripts/app-name.mjs'

// SHA-256 of the certificate that signs the installed app.
// With Play App Signing: Play Console > App signing key certificate. Never the upload or debug key.
export const releaseFingerprints = { atlas: [], breach: [] }

const products = { explore: 'atlas', battle: 'breach' }
const fingerprint = /^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/u

/** 그 도메인의 앱 하나만 적은 선언. 지문이 아직 없으면 undefined. */
export function assetLinks(mode, fingerprints = releaseFingerprints) {
  const product = Object.hasOwn(products, mode) ? products[mode] : undefined
  if (!product) return
  const list = fingerprints[product]
  if (!Array.isArray(list) || !list.every(each => typeof each === 'string' && fingerprint.test(each))) {
    throw new Error('Invalid SHA-256 certificate fingerprint for ' + product)
  }
  if (!list.length) return
  return [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: appVariant(product, 'prod').id, sha256_cert_fingerprints: [...list] },
  }]
}

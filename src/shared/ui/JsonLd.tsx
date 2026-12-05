import { headers } from 'next/headers'

/** schema.org data for search engines. `<` is escaped so no text can close the script. It carries the page's script nonce like every other script. */
export async function JsonLd({ data }: { data: Record<string, unknown> }) {
  const nonce = (await headers()).get('content-security-policy')?.match(/'nonce-([^']+)'/u)?.[1]
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</gu, '\\u003c') }} />
}

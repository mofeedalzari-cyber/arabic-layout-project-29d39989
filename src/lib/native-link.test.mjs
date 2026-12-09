import { expect, test } from 'bun:test';
import { trustedNativePath } from './native-link.ts';
test('native links reject other hosts and non-HTTPS URLs', () => { for (const url of ['https://other.test/app', 'http://karti.test/app', 'javascript:alert(1)', 'https://user:pass@karti.test/app']) expect(trustedNativePath(url, 'https://karti.test')).toBeNull(); });
test('native links preserve trusted app paths and supported custom scheme', () => { expect(trustedNativePath('https://karti.test/app/requests?id=1', 'https://karti.test')).toBe('/app/requests?id=1'); expect(trustedNativePath('wificards://app/cabin', 'https://karti.test')).toBe('/app/cabin'); });

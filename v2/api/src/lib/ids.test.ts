import { describe, expect, it } from 'vitest';
import { hmacSha256, newId, randomToken, sha256 } from './ids.js';

describe('id utilities', () => {
  it('creates sortable prefixed IDs', () => expect(newId('receipt')).toMatch(/^receipt_\d+_[a-f0-9-]+$/));
  it('creates high entropy refresh tokens', () => expect(randomToken().length).toBeGreaterThan(60));
  it('hashes deterministically', () => expect(sha256('scaninvo')).toHaveLength(64));
  it('peppers opaque tokens', () => expect(hmacSha256('token','a'.repeat(32))).not.toBe(hmacSha256('token','b'.repeat(32))));
});

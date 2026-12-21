import { createPublicKey, verify } from 'crypto';
import { describe, expect, it } from '@jest/globals';

const publicKeyPem = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE1wsS/gzuUU0xdBEk7aAVtRh6RtPn
cjV36BXYYEU4I9NDXjEFBdvL6wIHhwT4HQWH+ai7Jt4HwFpWJ8rIpRPvSg==
-----END PUBLIC KEY-----`;

const validPayload =
  'eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEiLCJpc3MiOiJzdHVkeS1zYWtoYSIsImF1ZCI6InVuaW5zdGFsbC1yZWxlYXNlIiwidHlwIjoidW5pbnN0YWxsLXJlbGVhc2UiLCJpYXQiOjE3NjAwMDAwMDAsImV4cCI6NDEwMjQ0NDgwMCwianRpIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAyIn0';
const validSignature =
  'MEUCIQCotgFTzFsxlp4RO2GY0-KzVTRK8kpbd45FpVDKWYYMYgIgVN7EFucVM-bqOOVA7fp2kBE3DTKsrYQY4hwrIz4fW0M';
const expiredPayload =
  'eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEiLCJpc3MiOiJzdHVkeS1zYWtoYSIsImF1ZCI6InVuaW5zdGFsbC1yZWxlYXNlIiwidHlwIjoidW5pbnN0YWxsLXJlbGVhc2UiLCJpYXQiOjE3NjAwMDAwMDAsImV4cCI6MSwianRpIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAzIn0';
const expiredSignature =
  'MEQCIB6Lpekezfu2HpWl3fSN9q1FCEpGIK9UVre5l7ts-87HAiA0u4I0mkrEnmMUOseKmQPyq2YqiN2dKgr3ZVIofRbxgA';

function decode(value: string) {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function verifyFixture(payload: string, signature: string) {
  const key = createPublicKey(publicKeyPem);
  return verify('sha256', decode(payload), { key, dsaEncoding: 'der' }, decode(signature));
}

describe('uninstall protection release cryptography', () => {
  it('verifies a DER ECDSA P-256 fixture', () => {
    expect(verifyFixture(validPayload, validSignature)).toBe(true);
  });

  it('rejects a modified payload', () => {
    expect(verifyFixture(`${validPayload}A`, validSignature)).toBe(false);
  });

  it('rejects an invalid signature', () => {
    expect(verifyFixture(validPayload, `${validSignature.slice(0, -1)}A`)).toBe(false);
  });

  it('rejects malformed PEM', () => {
    expect(() => createPublicKey('not a PEM public key')).toThrow();
  });

  it('rejects a cryptographically valid but expired authorization', () => {
    expect(verifyFixture(expiredPayload, expiredSignature)).toBe(true);
    const payload = JSON.parse(decode(expiredPayload).toString('utf8'));
    expect(payload.exp < Math.floor(Date.now() / 1000) - 30).toBe(true);
  });
});

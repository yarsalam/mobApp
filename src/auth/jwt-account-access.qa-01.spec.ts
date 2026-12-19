import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TemporaryOnlyGuard } from './temporary-only-guard.guard';

describe('JWT account access boundaries', () => {
  describe('ordinary JWT guard', () => {
    const guard = new JwtAuthGuard();

    it('accepts an active, completed, non-temporary account', () => {
      const user = {
        sub: 42,
        accountStatus: 'active',
        accountCompleted: true,
        temporary: false,
      };
      expect((guard as any).handleRequest(null, user, null)).toBe(user);
    });

    it.each([
      ['temporary token', { sub: 42, accountStatus: null, accountCompleted: false, temporary: true }],
      ['admin-blocked account', { sub: 42, accountStatus: 'admin_blocked', accountCompleted: true }],
      ['suspended account', { sub: 42, accountStatus: 'suspended', accountCompleted: true }],
      ['resigned account', { sub: 42, accountStatus: 'resigned', accountCompleted: true }],
      ['unknown account status', { sub: 42, accountStatus: 'unknown', accountCompleted: true }],
      ['null account status', { sub: 42, accountStatus: null, accountCompleted: true }],
      ['incomplete account', { sub: 42, accountStatus: 'active', accountCompleted: false }],
      ['missing completion flag', { sub: 42, accountStatus: 'active' }],
    ])('rejects %s', (_label, user) => {
      expect(() => (guard as any).handleRequest(null, user, null)).toThrow();
    });

    it('rejects a missing authenticated user', () => {
      expect(() => (guard as any).handleRequest(null, null, null)).toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('temporary registration guard', () => {
    const guard = new TemporaryOnlyGuard();

    it('accepts a temporary token for an incomplete null-status account', () => {
      const user = {
        sub: 42,
        accountStatus: null,
        accountCompleted: false,
        temporary: true,
      };
      expect((guard as any).handleRequest(null, user, null)).toBe(user);
    });

    it.each([
      ['ordinary token', { sub: 42, accountStatus: 'active', accountCompleted: true, temporary: false }],
      ['active status', { sub: 42, accountStatus: 'active', accountCompleted: false, temporary: true }],
      ['completed profile', { sub: 42, accountStatus: null, accountCompleted: true, temporary: true }],
      ['suspended status', { sub: 42, accountStatus: 'suspended', accountCompleted: false, temporary: true }],
      ['resigned status', { sub: 42, accountStatus: 'resigned', accountCompleted: false, temporary: true }],
      ['unknown status', { sub: 42, accountStatus: 'unknown', accountCompleted: false, temporary: true }],
    ])('rejects temporary token with %s', (_label, user) => {
      expect(() => (guard as any).handleRequest(null, user, null)).toThrow();
    });

    it('rejects a missing authenticated user', () => {
      expect(() => (guard as any).handleRequest(null, null, null)).toThrow(
        UnauthorizedException,
      );
    });
  });
});

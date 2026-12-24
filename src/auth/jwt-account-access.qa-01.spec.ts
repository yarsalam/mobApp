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
        purpose: 'ordinary',
      };
      expect((guard as any).handleRequest(null, user, null)).toBe(user);
    });

    it.each([
      ['temporary token', { sub: 42, accountStatus: null, accountCompleted: false, purpose: 'registration' }],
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

    it('accepts a registration-purpose token for an incomplete null-status account', () => {
      const user = {
        sub: 42,
        accountStatus: null,
        accountCompleted: false,
        purpose: 'registration',
      };
      expect((guard as any).handleRequest(null, user, null)).toBe(user);
    });

    it.each([
      ['ordinary token', { sub: 42, accountStatus: 'active', accountCompleted: true, purpose: 'ordinary' }],
      ['active status', { sub: 42, accountStatus: 'active', accountCompleted: false, purpose: 'registration' }],
      ['completed profile', { sub: 42, accountStatus: null, accountCompleted: true, purpose: 'registration' }],
      ['suspended status', { sub: 42, accountStatus: 'suspended', accountCompleted: false, purpose: 'registration' }],
      ['resigned status', { sub: 42, accountStatus: 'resigned', accountCompleted: false, purpose: 'registration' }],
      ['unknown status', { sub: 42, accountStatus: 'unknown', accountCompleted: false, purpose: 'registration' }],
    ])('rejects registration token with %s', (_label, user) => {
      expect(() => (guard as any).handleRequest(null, user, null)).toThrow();
    });

    it('rejects a missing authenticated user', () => {
      expect(() => (guard as any).handleRequest(null, null, null)).toThrow(
        UnauthorizedException,
      );
    });
  });
});

/// <reference types="jest" />
import { describe, it, expect } from '@jest/globals';
import {
  evaluatePaywallPolicy,
  hasEstablishedPresence,
  PaywallContext,
} from './paywall-policy.engine';

describe('hasEstablishedPresence', () => {
  it('accepts seven distinct active days in the last ten days', () => {
    expect(hasEstablishedPresence(7, 7)).toBe(true);
  });

  it('accepts twenty distinct active days in the last thirty days', () => {
    expect(hasEstablishedPresence(6, 20)).toBe(true);
  });

  it('rejects activity below both distinct-day thresholds', () => {
    expect(hasEstablishedPresence(6, 19)).toBe(false);
  });

  it('does not treat many events on one day as many active days', () => {
    expect(hasEstablishedPresence(1, 1)).toBe(false);
  });
});

describe('evaluatePaywallPolicy', () => {
  const base: PaywallContext = {
    phase: 'cold',
    trustScore: 70,
    deviceRisk: 10,
    credits: 0,
    vip: false,
    coldFreeEligible: true,
    coldFreeMessagesRemaining: 3,
  };

  it('allows at most the available cold-return quota', () => {
    expect(evaluatePaywallPolicy(base)).toMatchObject({
      allowed: true,
      reason: 'cold_phase_trusted',
      consumeCredits: false,
    });
  });

  it('requires credits after the three-message quota is exhausted', () => {
    expect(
      evaluatePaywallPolicy({ ...base, coldFreeMessagesRemaining: 0 }),
    ).toMatchObject({
      allowed: false,
      denyReason: 'credits_required',
      consumeCredits: false,
    });
  });

  it('does not grant cold free messages without a qualified two-way conversation', () => {
    expect(
      evaluatePaywallPolicy({ ...base, coldFreeEligible: false }),
    ).toMatchObject({
      allowed: false,
      denyReason: 'credits_required',
    });
  });

  it('requires the existing trust threshold', () => {
    expect(
      evaluatePaywallPolicy({ ...base, trustScore: 49 }),
    ).toMatchObject({ allowed: false, denyReason: 'credits_required' });
  });

  it('requires the existing device-risk threshold', () => {
    expect(
      evaluatePaywallPolicy({ ...base, deviceRisk: 41 }),
    ).toMatchObject({ allowed: false, denyReason: 'credits_required' });
  });

  it('uses credits outside cold phase', () => {
    expect(
      evaluatePaywallPolicy({ ...base, phase: 'warm', credits: 2 }),
    ).toMatchObject({
      allowed: true,
      reason: 'credits_available',
      consumeCredits: true,
    });
  });

  it('keeps the high device-risk block above VIP', () => {
    expect(
      evaluatePaywallPolicy({ ...base, vip: true, deviceRisk: 90 }),
    ).toMatchObject({
      allowed: false,
      denyReason: 'high_device_risk',
    });
  });

  it('keeps VIP free when device risk is not high', () => {
    expect(
      evaluatePaywallPolicy({ ...base, vip: true }),
    ).toMatchObject({
      allowed: true,
      reason: 'vip',
      consumeCredits: false,
    });
  });
});

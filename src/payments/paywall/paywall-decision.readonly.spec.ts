import { PaywallDecisionService } from './paywall-decision.service';

describe('PaywallDecisionService.canPerformActionReadOnly', () => {
  const phaseService = {
    getExistingReadOnly: jest.fn(),
    hasQualifiedConversation: jest.fn(),
    calculate: jest.fn(),
  };
  const creditsService = {
    getBalanceReadOnly: jest.fn(),
    get: jest.fn(),
    consume: jest.fn(),
  };
  const vipService = { hasVip: jest.fn() };
  const trustScoreService = { getTrustContext: jest.fn() };
  const userRepo = {
    findOne: jest.fn(),
    query: jest.fn(),
  };

  let service: PaywallDecisionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PaywallDecisionService(
      phaseService as any,
      creditsService as any,
      vipService as any,
      trustScoreService as any,
      userRepo as any,
    );
    phaseService.getExistingReadOnly.mockResolvedValue({
      userId: 7,
      phase: 'cold',
    });
    phaseService.hasQualifiedConversation.mockResolvedValue(true);
    creditsService.getBalanceReadOnly.mockResolvedValue(0);
    vipService.hasVip.mockResolvedValue(false);
    trustScoreService.getTrustContext.mockResolvedValue({
      trustScore: 60,
      deviceRisk: 0,
    });
    userRepo.findOne.mockResolvedValue({
      id: 7,
      isCompleted: true,
      metadata: {
        paywallColdQuota: {
          expiresAt: Date.now() + 86400000,
          used: 0,
        },
      },
    });
    userRepo.query.mockResolvedValue([
      { active_days_10d: 7, active_days_30d: 7 },
    ]);
  });

  it('evaluates the persisted state without recalculating phase or consuming/creating anything', async () => {
    const result = await service.canPerformActionReadOnly(7, 1);

    expect(result).toMatchObject({
      allowed: true,
      reason: 'cold_phase_trusted',
      phase: 'cold',
      balance: 0,
    });
    expect(phaseService.getExistingReadOnly).toHaveBeenCalledWith(7);
    expect(phaseService.hasQualifiedConversation).toHaveBeenCalledWith(7);
    expect(phaseService.calculate).not.toHaveBeenCalled();
    expect(creditsService.getBalanceReadOnly).toHaveBeenCalledWith(7);
    expect(creditsService.get).not.toHaveBeenCalled();
    expect(creditsService.consume).not.toHaveBeenCalled();
  });

  it('does not grant cold-free eligibility when no persisted phase exists', async () => {
    phaseService.getExistingReadOnly.mockResolvedValue(null);

    const result = await service.canPerformActionReadOnly(7, 1);

    expect(result).toMatchObject({
      allowed: false,
      denyReason: 'credits_required',
      phase: 'unknown',
    });
  });
});

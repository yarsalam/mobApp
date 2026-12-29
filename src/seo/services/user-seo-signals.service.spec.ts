import { UserSEOSignalsService } from './user-seo-signals.service';

describe('UserSEOSignalsService', () => {
  it('does not emit hardcoded audience metrics without a verified source', async () => {
    const service = new UserSEOSignalsService();
    await expect(service.analyzeUserSignals()).resolves.toBeNull();
  });
});

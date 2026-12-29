import { ExternalSEOToolsService } from './external-seo-tools.service';

describe('ExternalSEOToolsService no synthetic fallbacks', () => {
  const originalEnv = { ...process.env };
  let service: ExternalSEOToolsService;
  let http: any;
  let redis: any;

  beforeEach(() => {
    delete process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    delete process.env.GA4_PROPERTY_ID;
    delete process.env.GOOGLE_SEARCH_CONSOLE_SITE;
    delete process.env.APP_URL;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.SERPER_API_KEY;
    delete process.env.DATAFORSEO_LOGIN;
    delete process.env.DATAFORSEO_PASSWORD;
    http = {
      get: jest.fn().mockRejectedValue(new Error('provider unavailable')),
      post: jest.fn().mockRejectedValue(new Error('provider unavailable')),
    };
    redis = { get: jest.fn().mockResolvedValue(null), set: jest.fn().mockResolvedValue('OK') };
    service = new ExternalSEOToolsService(http, redis);
    (service as any)._getGoogleToken = jest.fn().mockResolvedValue(null);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns null when Search Console credentials are missing', async () => {
    await expect(service.getSearchConsoleData('https://example.test/')).resolves.toBeNull();
  });

  it('returns null when GA4 property is not configured', async () => {
    await expect(service.getAnalyticsData()).resolves.toBeNull();
  });

  it('returns null when PageSpeed provider fails', async () => {
    await expect(service.getPageSpeedMetrics('https://example.test')).resolves.toBeNull();
  });

  it('returns null when SERP credentials are missing', async () => {
    await expect(service.getLiveSerpRanking('keyword', 'example.test')).resolves.toBeNull();
  });

  it('returns null when backlink credentials are missing', async () => {
    await expect(service.getBacklinkData('example.test')).resolves.toBeNull();
  });
});

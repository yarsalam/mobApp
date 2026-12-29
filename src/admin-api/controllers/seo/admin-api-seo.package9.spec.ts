import { ServiceUnavailableException } from '@nestjs/common';
import { AdminApiSeoController } from './admin-api-seo.controller';

describe('Package 9 Search Console failure contract', () => {
  let controller: AdminApiSeoController;
  const externalTools = { getSearchConsoleData: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    controller = Object.create(AdminApiSeoController.prototype) as AdminApiSeoController;
    (controller as any).externalTools = externalTools;
  });

  it('returns an empty list only when Search Console successfully reports no rows', async () => {
    externalTools.getSearchConsoleData.mockResolvedValue({ rows: [], dataAvailable: false });
    await expect(controller.getKeywordsRanking()).resolves.toEqual([]);
  });

  it('returns HTTP 503 semantics when the Search Console provider is unavailable', async () => {
    externalTools.getSearchConsoleData.mockResolvedValue(null);
    await expect(controller.getKeywordsRanking()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects malformed Search Console responses instead of treating them as no data', async () => {
    externalTools.getSearchConsoleData.mockResolvedValue({ rows: null });
    await expect(controller.getKeywordsRanking()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('maps verified Search Console rows and filters keywords case-insensitively', async () => {
    externalTools.getSearchConsoleData.mockResolvedValue({
      rows: [
        { keys: ['Yarsalam Dating', 'https://yarsalam.top/'], position: 4.4, impressions: 120, clicks: 12, ctr: 0.1 },
        { keys: ['Other Query', 'https://yarsalam.top/other'], position: 8, impressions: 80, clicks: 4, ctr: 0.05 },
      ],
      dataAvailable: true,
    });

    await expect(controller.getKeywordsRanking('yarsalam')).resolves.toEqual([
      {
        keyword: 'Yarsalam Dating',
        page: 'https://yarsalam.top/',
        position: 4,
        volume: 120,
        clicks: 12,
        ctr: 0.1,
        trend: 'up',
        difficulty: undefined,
      },
    ]);
  });
});

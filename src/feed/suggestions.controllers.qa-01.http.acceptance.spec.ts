import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { FeedController } from './feed.controller';
import { FeedAssemblerService } from './services/feed-assembler.service';
import { FeedPromotionService } from './services/feed-promotion.service';
import { SuggestionController } from 'src/suggestion/suggestion.controller';
import { SuggestionService } from 'src/suggestion/suggestion.service';
import { UserEventService } from 'src/user-event/user-event.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

describe('QA-01 — Feed and Suggestions HTTP controller boundaries', () => {
  let app: INestApplication;

  const feedAssembler = {
    buildFeed: jest.fn<(...args: any[]) => Promise<any>>(),
  };

  const feedPromotion = {
    dismissPromotion: jest.fn<(...args: any[]) => Promise<any>>(),
    trackPromotionClick: jest.fn<(...args: any[]) => Promise<any>>(),
  };

  const suggestionService = {
    getSuggestionsForUser: jest.fn<(...args: any[]) => Promise<any>>(),
  };

  const userEventService = {
    log: jest.fn<(...args: any[]) => Promise<void>>(),
  };

  const suggestionFixture = {
    id: 456,
    nickname: 'qa-suggestion',
    age: 28,
    city: 'Berlin',
    gender: 'women',
    avatar: '/user-image/public/approved.webp',
    compatibilityScore: 82,
    isOnline: false,
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [FeedController, SuggestionController],
      providers: [
        { provide: FeedAssemblerService, useValue: feedAssembler },
        { provide: FeedPromotionService, useValue: feedPromotion },
        { provide: SuggestionService, useValue: suggestionService },
        { provide: UserEventService, useValue: userEventService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context) => {
          const req = context.switchToHttp().getRequest();
          if (req.headers['x-qa-auth'] !== 'allow') return false;

          // Synthetic identity: this does not verify a real JWT.
          req.user = { id: 123 };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();

    feedAssembler.buildFeed.mockResolvedValue([
      { id: 456, nickname: 'qa-feed-user' },
    ]);

    suggestionService.getSuggestionsForUser.mockResolvedValue([
      suggestionFixture,
    ]);

    feedPromotion.dismissPromotion.mockResolvedValue({ success: true });
    feedPromotion.trackPromotionClick.mockResolvedValue({ success: true });
    userEventService.log.mockResolvedValue(undefined);
  });

  describe('authentication guard boundary', () => {
    it('rejects unauthenticated GET /feed requests', async () => {
      await request(app.getHttpServer()).get('/feed').expect(403);

      expect(feedAssembler.buildFeed).not.toHaveBeenCalled();
    });

    it('rejects unauthenticated GET /suggestions requests', async () => {
      await request(app.getHttpServer()).get('/suggestions').expect(403);

      expect(suggestionService.getSuggestionsForUser).not.toHaveBeenCalled();
    });
  });

  describe('GET /feed', () => {
    it('uses the guarded user ID, clamps limit to 50, and returns the mobile envelope', async () => {
      const response = await request(app.getHttpServer())
        .get('/feed?limit=999&city=Berlin&userId=999')
        .set('x-qa-auth', 'allow')
        .expect(200);

      expect(feedAssembler.buildFeed).toHaveBeenCalledWith(123, {
        limit: 50,
        city: 'Berlin',
      });

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual([
        { id: 456, nickname: 'qa-feed-user' },
      ]);
      expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
    });

    it('uses the default limit of 20 when limit is omitted', async () => {
      await request(app.getHttpServer())
        .get('/feed')
        .set('x-qa-auth', 'allow')
        .expect(200);

      expect(feedAssembler.buildFeed).toHaveBeenCalledWith(123, {
        limit: 20,
        city: undefined,
      });
    });

    it('clamps zero and negative limits to 1', async () => {
      await request(app.getHttpServer())
        .get('/feed?limit=0')
        .set('x-qa-auth', 'allow')
        .expect(200);

      expect(feedAssembler.buildFeed).toHaveBeenCalledWith(123, {
        limit: 1,
        city: undefined,
      });
    });

    it('does not convert a service failure into a successful feed response', async () => {
      feedAssembler.buildFeed.mockRejectedValueOnce(
        new Error('relation lookup failed'),
      );

      await request(app.getHttpServer())
        .get('/feed')
        .set('x-qa-auth', 'allow')
        .expect(500);
    });
  });

  describe('GET /suggestions', () => {
    it('uses the guarded user ID, parses query values, and returns the mobile array contract', async () => {
      const response = await request(app.getHttpServer())
        .get('/suggestions?limit=10&city=Berlin&userId=999')
        .set('x-qa-auth', 'allow')
        .expect(200);

      expect(suggestionService.getSuggestionsForUser).toHaveBeenCalledWith(
        123,
        {
          limit: 10,
          city: 'Berlin',
        },
      );

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body).toHaveLength(1);
      expect(response.body[0]).toMatchObject({
        id: 456,
        nickname: 'qa-suggestion',
        age: 28,
        city: 'Berlin',
        gender: 'women',
        avatar: '/user-image/public/approved.webp',
      });

      expect(response.body[0]).not.toHaveProperty('userImages');
    });

    it.each(['abc', '', '%20%20'])(
      'uses the service default when limit is invalid or blank (%s)',
      async limit => {
        await request(app.getHttpServer())
          .get(`/suggestions?limit=${limit}`)
          .set('x-qa-auth', 'allow')
          .expect(200);

        expect(suggestionService.getSuggestionsForUser).toHaveBeenCalledWith(
          123,
          {
            limit: undefined,
            city: undefined,
          },
        );
      },
    );

    it('passes through a service failure instead of returning suggestions', async () => {
      suggestionService.getSuggestionsForUser.mockRejectedValueOnce(
        new Error('relation lookup failed'),
      );

      await request(app.getHttpServer())
        .get('/suggestions?limit=10')
        .set('x-qa-auth', 'allow')
        .expect(500);
    });
  });
});

jest.mock('src/helpers/resizeImage', () => ({
  resizeAndSaveImageHelper: jest.fn(),
}));

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { UserImageController } from '../user_images/user_images.controller';
import { UserImageService } from '../user_images/user_images.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

const request = require('supertest');

const binaryParser = (response: any, callback: any) => {
  const chunks: Buffer[] = [];

  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
};

describe('PROFILE-PRIVACY-033..035 — B2 protected image HTTP boundary', () => {
  let app: NestExpressApplication;
  let root: string;
  let publicRoot: string;
  let privateImagePath: string;

  const getAuthorizedImagePath = jest.fn(
    async (
      ownerId: number,
      size: string,
      filename: string,
      viewerId: number,
    ): Promise<string> => {
      if (
        ownerId !== 10 ||
        size !== '800' ||
        filename !== 'secret.webp' ||
        ![10, 20].includes(viewerId)
      ) {
        throw new NotFoundException('Image not found');
      }

      return privateImagePath;
    },
  );

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'yarsalam-b2-http-'));
    publicRoot = path.join(root, 'public');
    privateImagePath = path.join(
      root,
      'private',
      'user-images',
      '10',
      '800',
      'secret.webp',
    );

    await fs.mkdir(path.dirname(privateImagePath), { recursive: true });
    await fs.mkdir(publicRoot, { recursive: true });

    await fs.writeFile(privateImagePath, 'approved-private-image');
    await fs.writeFile(
      path.join(root, 'private', 'user-images', '10', '800', 'pending.webp'),
      'pending-private-image',
    );
    await fs.writeFile(
      path.join(root, 'private', 'user-images', '10', '800', 'rejected.webp'),
      'rejected-private-image',
    );
    await fs.writeFile(
      path.join(publicRoot, 'public.txt'),
      'public-static-asset',
    );

    const moduleRef = await Test.createTestingModule({
      controllers: [UserImageController],
      providers: [
        {
          provide: UserImageService,
          useValue: { getAuthorizedImagePath },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: any) => {
          const req = context.switchToHttp().getRequest();
          const authorization = req.headers.authorization;

          if (authorization === 'Bearer owner-token') {
            req.user = { sub: 10 };
            return true;
          }

          if (authorization === 'Bearer allowed-viewer-token') {
            req.user = { sub: 20 };
            return true;
          }

          if (authorization === 'Bearer denied-viewer-token') {
            req.user = { sub: 30 };
            return true;
          }

          return false;
        },
      })
      .compile();

    app = moduleRef.createNestApplication() as NestExpressApplication;

    // Mirror the Express static serving behavior used by the application.
    app.useStaticAssets(publicRoot);

    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (root) await fs.rm(root, { recursive: true, force: true });
  });

  it('033 — rejects image-file requests without authentication', async () => {
    const response = await request(app.getHttpServer())
      .get('/user-image/file/10/800/secret.webp');

    expect(response.status).toBe(403);
    expect(getAuthorizedImagePath).not.toHaveBeenCalled();
  });

  it('034 — allows the owner to receive an approved private image', async () => {
    const response = await request(app.getHttpServer())
      .get('/user-image/file/10/800/secret.webp')
      .set('Authorization', 'Bearer owner-token')
      .buffer(true)
      .parse(binaryParser);

    expect(response.status).toBe(200);
    expect(response.body.toString()).toBe('approved-private-image');
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('allows an authorized viewer and rejects an unauthorized viewer', async () => {
    const allowed = await request(app.getHttpServer())
      .get('/user-image/file/10/800/secret.webp')
      .set('Authorization', 'Bearer allowed-viewer-token')
      .buffer(true)
      .parse(binaryParser);

    expect(allowed.status).toBe(200);
    expect(allowed.body.toString()).toBe('approved-private-image');

    const denied = await request(app.getHttpServer())
      .get('/user-image/file/10/800/secret.webp')
      .set('Authorization', 'Bearer denied-viewer-token');

    expect(denied.status).toBe(404);
  });

  it('035 — does not expose pending or rejected files through the protected route', async () => {
    for (const filename of ['pending.webp', 'rejected.webp']) {
      const response = await request(app.getHttpServer())
        .get(`/user-image/file/10/800/${filename}`)
        .set('Authorization', 'Bearer owner-token');

      expect(response.status).toBe(404);
    }
  });

  it('does not expose private image files through legacy static URLs', async () => {
    for (const filename of [
      'secret.webp',
      'pending.webp',
      'rejected.webp',
    ]) {
      const response = await request(app.getHttpServer())
        .get(`/images/users/10/800/${filename}`);

      expect(response.status).toBe(404);
    }
  });

  it('keeps unrelated public static assets accessible', async () => {
    const response = await request(app.getHttpServer())
      .get('/public.txt');

    expect(response.status).toBe(200);
    expect(response.text).toBe('public-static-asset');
  });
});

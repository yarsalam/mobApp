jest.mock('src/helpers/resizeImage', () => ({ resizeAndSaveImageHelper: jest.fn() }));
import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { UserImageController } from '../user_images/user_images.controller';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

describe('PROFILE-PRIVACY-030..032 — Image access boundary', () => {
  it('030 — image listing receives both target and authenticated viewer IDs', async () => {
    const images = [
      {
        url: '/user-image/file/77/800/approved.webp',
        isMain: true,
      },
    ];

    const service: any = {
      getImagesByUserId: jest.fn(async () => images),
    };

    const controller = new UserImageController(service);

    const result = await controller.getUserImages(77, {
      user: { sub: '88' },
    });

    expect(service.getImagesByUserId).toHaveBeenCalledWith(77, 88);
    expect(result).toEqual({ images });
    expect(controller.getUserImages.length).toBe(2);
  });

  it('031 — image controller has authentication guard but image-list method has no separate ownership guard', () => {
    const classGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      UserImageController,
    );

    const methodGuards = Reflect.getMetadata(
      GUARDS_METADATA,
      UserImageController.prototype.getUserImages,
    );

    expect(classGuards).toContain(JwtAuthGuard);
    expect(methodGuards).toBeUndefined();
  });

  it('032 — protected image delivery is implemented by the authenticated file endpoint', () => {
    const controllerSource = readFileSync(
      join(process.cwd(), 'src/user_images/user_images.controller.ts'),
      'utf8',
    );

    expect(controllerSource).toContain(
      "file/:userId/:size/:filename",
    );
    expect(controllerSource).toContain('getAuthorizedImagePath');
    expect(controllerSource).toContain('StreamableFile');
  });
});

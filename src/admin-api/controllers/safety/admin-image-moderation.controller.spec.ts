import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { AdminImageModerationController } from './admin-image-moderation.controller';
import { AdminImageModerationService } from '../../services/admin-image-moderation.service';
import { promises as fs, createReadStream } from 'fs';

jest.mock('fs', () => {
  const actual = jest.requireActual<typeof import('fs')>('fs');
  return {
    ...actual,
    createReadStream: jest.fn(() => 'mock-image-stream'),
    promises: {
      ...actual.promises,
      stat: jest.fn(),
    },
  };
});

jest.mock('../../../user_images/image-storage', () => ({
  getPrivateUserImagePath: jest.fn(
    (ownerId: number, size: string, filename: string) =>
      `/private/user-images/${ownerId}/${size}/${filename}`,
  ),
}));

describe('AdminImageModerationController', () => {
  let controller: AdminImageModerationController;
  let service: jest.Mocked<AdminImageModerationService>;

  const request = (adminActorId?: number) => ({ adminActorId }) as any;

  beforeEach(() => {
    jest.clearAllMocks();

    service = {
      listFlaggedImages: jest.fn(),
      listUserImages: jest.fn(),
      findImageForPreview: jest.fn(),
      approve: jest.fn(),
      reject: jest.fn(),
      requeue: jest.fn(),
    } as any;

    controller = new AdminImageModerationController(service);
  });

  it('lists flagged images through the moderation service', async () => {
    const result = [{ id: 1 }];
    service.listFlaggedImages.mockResolvedValue(result as any);

    await expect(controller.getFlaggedImages()).resolves.toBe(result);
    expect(service.listFlaggedImages).toHaveBeenCalledTimes(1);
  });

  it('lists images for the requested owner', async () => {
    const result = [{ id: 10 }];
    service.listUserImages.mockResolvedValue(result as any);

    await expect(controller.getUserImages(25)).resolves.toBe(result);
    expect(service.listUserImages).toHaveBeenCalledWith(25);
  });

  it('rejects unsupported preview sizes before querying the service', async () => {
    await expect(
      controller.previewImage(10, 20, '1600'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(service.findImageForPreview).not.toHaveBeenCalled();
  });

  it('returns 404 when the requested image does not exist', async () => {
    service.findImageForPreview.mockResolvedValue(null as any);

    await expect(controller.previewImage(10, 20, '400')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it.each(['../secret.webp', '..', '.', 'folder\\secret.webp', '/etc/passwd'])(
    'rejects unsafe filename: %s',
    async (filename) => {
      service.findImageForPreview.mockResolvedValue({
        id: 20,
        filename,
      } as any);

      await expect(
        controller.previewImage(10, 20, '400'),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(fs.stat).not.toHaveBeenCalled();
      expect(createReadStream).not.toHaveBeenCalled();
    },
  );

  it('streams an existing private image using the database filename', async () => {
    service.findImageForPreview.mockResolvedValue({
      id: 20,
      filename: 'image-20.webp',
    } as any);

    (fs.stat as jest.MockedFunction<typeof fs.stat>).mockResolvedValue({
      isFile: () => true,
    } as Awaited<ReturnType<typeof fs.stat>>);

    const result = await controller.previewImage(10, 20, '400');

    expect(result).toBeInstanceOf(StreamableFile);
    expect(service.findImageForPreview).toHaveBeenCalledWith(10, 20);
    expect(fs.stat).toHaveBeenCalledWith(
      '/private/user-images/10/400/image-20.webp',
    );
    expect(createReadStream).toHaveBeenCalledWith(
      '/private/user-images/10/400/image-20.webp',
    );
  });

  it('rejects a filesystem path that is not a regular file', async () => {
    service.findImageForPreview.mockResolvedValue({
      id: 20,
      filename: 'image-20.webp',
    } as any);

    (fs.stat as jest.MockedFunction<typeof fs.stat>).mockResolvedValue({
      isFile: () => false,
    } as Awaited<ReturnType<typeof fs.stat>>);

    await expect(controller.previewImage(10, 20, '400')).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(createReadStream).not.toHaveBeenCalled();
  });

  it('requires a verified admin actor before requeueing', () => {
    expect(() => controller.requeueImage(10, 20, request())).toThrow(
      BadRequestException,
    );
    expect(service.requeue).not.toHaveBeenCalled();
  });

  it('requeues using the verified Admin actor ID', async () => {
    service.requeue.mockResolvedValue({ success: true } as any);
    await controller.requeueImage(10, 20, request(7));
    expect(service.requeue).toHaveBeenCalledWith(20, 10, 7);
  });

  it('requires a verified admin actor before approving', () => {
    expect(() => controller.approveImage(10, 20, {}, request())).toThrow(
      BadRequestException,
    );

    expect(service.approve).not.toHaveBeenCalled();
  });

  it('approves with the verified admin actor ID', async () => {
    service.approve.mockResolvedValue({ success: true } as any);

    await controller.approveImage(10, 20, {}, request(7));

    expect(service.approve).toHaveBeenCalledWith(20, 10, 7, undefined);
  });

  it('requires a verified admin actor before rejecting', () => {
    expect(() =>
      controller.rejectImage(10, 20, { reason: 'reason' }, request(0)),
    ).toThrow(BadRequestException);

    expect(service.reject).not.toHaveBeenCalled();
  });

  it('passes the rejection reason and verified actor to the service', async () => {
    service.reject.mockResolvedValue({ success: true } as any);

    await controller.rejectImage(
      10,
      20,
      { reason: 'Policy violation' },
      request(7),
    );

    expect(service.reject).toHaveBeenCalledWith(20, 10, 7, 'Policy violation');
  });
});

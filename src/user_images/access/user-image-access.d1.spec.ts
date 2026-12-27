import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UserImageAccessService } from './user-image-access.service';
import { ImageVisibility } from '../enums/image-visibility.enum';

describe('D1 — UserImageAccessService authorization', () => {
  let service: UserImageAccessService;
  let selectedUserRepository: any;
  let messageRepository: any;
  let blockRepository: any;

  const image = (visibility: ImageVisibility, overrides: any = {}) => ({
    id: 50,
    approved: true,
    moderationStatus: 'approved',
    aiAnalysisStatus: 'completed',
    aiSafetyStatus: 'clear',
    visibility,
    ...overrides,
  });

  beforeEach(() => {
    selectedUserRepository = {
      findOne: jest.fn<any>(async () => null),
    };
    messageRepository = {
      count: jest.fn<any>(async () => 0),
    };
    blockRepository = {
      findOne: jest.fn<any>(async () => null),
    };

    service = new UserImageAccessService(
      {} as any,
      selectedUserRepository,
      messageRepository,
      blockRepository,
    );
  });

  it('denies images unless moderation and AI safety approval fields are valid', async () => {
    await expect(
      service.canViewImage(
        image(ImageVisibility.PUBLIC, { approved: false }) as any,
        10,
        20,
      ),
    ).resolves.toBe(false);

    await expect(
      service.canViewImage(
        image(ImageVisibility.PUBLIC, { moderationStatus: 'pending' }) as any,
        10,
        20,
      ),
    ).resolves.toBe(false);

    await expect(
      service.canViewImage(
        image(ImageVisibility.PUBLIC, {
          aiAnalysisStatus: 'pending',
          aiSafetyStatus: 'unknown',
        }) as any,
        10,
        20,
      ),
    ).resolves.toBe(false);

    await expect(
      service.canViewImage(
        image(ImageVisibility.PUBLIC, {
          approved: false,
          moderationStatus: 'flagged',
          aiSafetyStatus: 'flagged',
        }) as any,
        10,
        20,
      ),
    ).resolves.toBe(false);
  });

  it('allows the owner to view their own pending private upload', async () => {
    await expect(
      service.canViewImage(
        image(ImageVisibility.PRIVATE, {
          approved: false,
          moderationStatus: 'pending',
          aiAnalysisStatus: 'pending',
          aiSafetyStatus: 'unknown',
        }) as any,
        10,
        10,
      ),
    ).resolves.toBe(true);

    expect(blockRepository.findOne).not.toHaveBeenCalled();
  });

  it('allows public images to an unblocked viewer', async () => {
    await expect(
      service.canViewImage(image(ImageVisibility.PUBLIC) as any, 10, 20),
    ).resolves.toBe(true);
  });

  it('denies private images to non-owners', async () => {
    await expect(
      service.canViewImage(image(ImageVisibility.PRIVATE) as any, 10, 20),
    ).resolves.toBe(false);
  });

  it('allows only selected users for selected_users visibility', async () => {
    selectedUserRepository.findOne.mockResolvedValue({ id: 1 });

    await expect(
      service.canViewImage(image(ImageVisibility.SELECTED_USERS) as any, 10, 20),
    ).resolves.toBe(true);

    selectedUserRepository.findOne.mockResolvedValue(null);

    await expect(
      service.canViewImage(image(ImageVisibility.SELECTED_USERS) as any, 10, 21),
    ).resolves.toBe(false);
  });

  it('requires approved persisted messages in both directions for chat_contacts', async () => {
    messageRepository.count
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1);

    await expect(
      service.canViewImage(image(ImageVisibility.CHAT_CONTACTS) as any, 10, 20),
    ).resolves.toBe(true);

    expect(messageRepository.count).toHaveBeenNthCalledWith(1, {
      where: {
        from_id: 20,
        to_id: 10,
        moderationStatus: 'approved',
      },
    });

    expect(messageRepository.count).toHaveBeenNthCalledWith(2, {
      where: {
        from_id: 10,
        to_id: 20,
        moderationStatus: 'approved',
      },
    });

    messageRepository.count.mockReset();
    messageRepository.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);

    await expect(
      service.canViewImage(image(ImageVisibility.CHAT_CONTACTS) as any, 10, 20),
    ).resolves.toBe(false);
  });

  it('denies access when either user has blocked the other', async () => {
    blockRepository.findOne.mockResolvedValue({ id: 1 });

    await expect(
      service.canViewImage(image(ImageVisibility.PUBLIC) as any, 10, 20),
    ).resolves.toBe(false);

    expect(blockRepository.findOne).toHaveBeenCalledWith({
      where: [
        { user: { id: 10 }, targetUser: { id: 20 } },
        { user: { id: 20 }, targetUser: { id: 10 } },
      ],
    });
  });

  it('rejects invalid owner or viewer IDs', async () => {
    await expect(
      service.canViewImage(image(ImageVisibility.PUBLIC) as any, 0, 20),
    ).resolves.toBe(false);

    await expect(
      service.canViewImage(image(ImageVisibility.PUBLIC) as any, 10, -1),
    ).resolves.toBe(false);
  });

  it('filters a collection using the same authorization policy', async () => {
    const images = [
      image(ImageVisibility.PUBLIC, { id: 1 }),
      image(ImageVisibility.PRIVATE, { id: 2 }),
      image(ImageVisibility.PUBLIC, { id: 3, approved: false }),
    ] as any[];

    await expect(
      service.filterVisibleImages(images, 10, 20),
    ).resolves.toEqual([images[0]]);
  });
});

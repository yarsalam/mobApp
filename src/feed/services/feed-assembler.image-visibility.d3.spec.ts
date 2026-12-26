import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { FeedAssemblerService } from './feed-assembler.service';
import { ImageVisibility } from 'src/user_images/enums/image-visibility.enum';

describe('Feed image visibility — D3', () => {
  const service = Object.create(FeedAssemblerService.prototype) as any;

  let allowedVisibilities: Set<ImageVisibility>;
  let filterVisibleImages: ReturnType<typeof jest.fn>;

  const image = (
    visibility: ImageVisibility,
    url: string,
    isMain = false,
    overrides: Record<string, unknown> = {},
  ) =>
    ({
      id: url,
      visibility,
      url,
      isMain,
      approved: true,
      moderationStatus: 'approved',
      ...overrides,
    }) as any;

  const mapUser = (userImages: any[], viewerId = 10) =>
    service.mapUserToFeed(
      {
        id: 20,
        nickname: 'synthetic-user',
        gender: 'female',
        age: 30,
        userImages,
      },
      viewerId,
    );

  beforeEach(() => {
    allowedVisibilities = new Set();

    filterVisibleImages = jest.fn(
      async (images: any[], _ownerId: number, _viewerId: number) =>
        images.filter(
          (item) =>
            item.approved === true &&
            item.moderationStatus === 'approved' &&
            allowedVisibilities.has(item.visibility),
        ),
    );

    service.imageAccess = { filterVisibleImages };
  });

  it('includes public and reciprocal-contact images when authorized', async () => {
    allowedVisibilities = new Set([
      ImageVisibility.PUBLIC,
      ImageVisibility.CHAT_CONTACTS,
    ]);

    const images = [
      image(ImageVisibility.PUBLIC, '/public.webp'),
      image(ImageVisibility.CHAT_CONTACTS, '/contacts.webp', true),
      image(ImageVisibility.PRIVATE, '/private.webp'),
    ];

    const result = await mapUser(images);

    expect(result.userImages).toEqual([
      { url: '/contacts.webp', isMain: true },
    ]);
    expect(filterVisibleImages).toHaveBeenCalledWith(images, 20, 10);
  });

  it('includes selected-user images only when the access service authorizes them', async () => {
    allowedVisibilities = new Set([ImageVisibility.SELECTED_USERS]);

    const result = await mapUser([
      image(ImageVisibility.SELECTED_USERS, '/selected.webp', true),
      image(ImageVisibility.PRIVATE, '/private.webp'),
    ]);

    expect(result.userImages).toEqual([
      { url: '/selected.webp', isMain: true },
    ]);
  });

  it('never exposes pending or rejected images', async () => {
    allowedVisibilities = new Set([ImageVisibility.PUBLIC]);

    const result = await mapUser([
      image(ImageVisibility.PUBLIC, '/pending.webp', true, {
        approved: false,
        moderationStatus: 'pending',
      }),
      image(ImageVisibility.PUBLIC, '/rejected.webp', false, {
        moderationStatus: 'rejected',
      }),
    ]);

    expect(result.userImages).toEqual([]);
  });

  it('does not expose private images to an unauthorized viewer', async () => {
    allowedVisibilities = new Set();

    const result = await mapUser([
      image(ImageVisibility.PRIVATE, '/private.webp', true),
    ]);

    expect(result.userImages).toEqual([]);
  });

  it('uses the first authorized image when the main image is not visible', async () => {
    allowedVisibilities = new Set([ImageVisibility.PUBLIC]);

    const result = await mapUser([
      image(ImageVisibility.PRIVATE, '/private-main.webp', true),
      image(ImageVisibility.PUBLIC, '/first-public.webp'),
      image(ImageVisibility.PUBLIC, '/second-public.webp'),
    ]);

    expect(result.userImages).toEqual([
      { url: '/first-public.webp', isMain: true },
    ]);
  });
});

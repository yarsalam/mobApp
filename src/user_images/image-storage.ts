import * as path from 'path';

export const USER_IMAGE_PRIVATE_ROOT = path.resolve(
  process.cwd(),
  'private',
  'user-images',
);

export function getPrivateUserImagePath(
  userId: number,
  size: string,
  filename: string,
): string {
  return path.join(
    USER_IMAGE_PRIVATE_ROOT,
    String(userId),
    size,
    filename,
  );
}

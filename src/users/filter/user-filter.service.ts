import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { FilterUsersDto } from '../dto/FilterUsersDto';

@Injectable()
export class UserFilterService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async filterUsers(
    filterDto: FilterUsersDto,
    currentUserId: number,
    page = 0,
    limit = 10,
  ): Promise<User[]> {
    const currentUser = await this.userRepo.findOne({
      where: { id: currentUserId },
    });
    if (!currentUser) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    if (currentUser.status !== 'active' || currentUser.isCompleted !== true) {
      throw new ForbiddenException('حساب کاربری برای جست‌وجوی کاربران فعال نیست');
    }
    const oppositeGender = currentUser.gender === 'women' ? 'men' : 'women';

    const query = this.userRepo
      .createQueryBuilder('user')
      .leftJoinAndSelect(
        'user.userImages',
        'mainImage',
        'mainImage.isMain = :isMain AND mainImage.approved = :approved AND mainImage.moderationStatus = :moderationStatus AND mainImage.aiAnalysisStatus = :aiAnalysisStatus AND mainImage.aiSafetyStatus IN (:...aiSafetyStatuses)',
        {
          isMain: true,
          approved: true,
          moderationStatus: 'approved',
          aiAnalysisStatus: 'completed',
          aiSafetyStatuses: ['clear', 'flagged'],
        },
      )
      .andWhere('user.gender = :oppositeGender', { oppositeGender })
      .andWhere('user.status = :status', { status: 'active' })
      .andWhere('user.isCompleted = :completed', { completed: true })
      .andWhere('user.id != :myId', { myId: currentUserId });
    // فقط ستون‌هایی که واقعاً روی entity وجود دارن
    const arrayFields = [
      'marital',
      'province',
      'city',
      'nationality',
      'education',
      'employment',
      'health',
      'religion',
    ];

    for (const key of arrayFields) {
      const value = filterDto[key];
      if (value && Array.isArray(value) && value.length > 0) {
        query.andWhere(`user.${key} IN (:...${key})`, { [key]: value });
      }
    }

    if (filterDto.minHeight !== undefined) {
      query.andWhere('user.height >= :minHeight', {
        minHeight: +filterDto.minHeight,
      });
    }
    if (filterDto.maxHeight !== undefined) {
      query.andWhere('user.height <= :maxHeight', {
        maxHeight: +filterDto.maxHeight,
      });
    }
    if (filterDto.minWeight !== undefined) {
      query.andWhere('user.weight >= :minWeight', {
        minWeight: +filterDto.minWeight,
      });
    }
    if (filterDto.maxWeight !== undefined) {
      query.andWhere('user.weight <= :maxWeight', {
        maxWeight: +filterDto.maxWeight,
      });
    }

    const currentYear = new Date().getFullYear();
    if (filterDto.minAge !== undefined) {
      const maxBirthYear = currentYear - +filterDto.minAge;
      query.andWhere('user.birth_year <= :maxBirthYear', {
        maxBirthYear: `${maxBirthYear}`,
      });
    }
    if (filterDto.maxAge !== undefined) {
      const minBirthYear = currentYear - +filterDto.maxAge;
      query.andWhere('user.birth_year >= :minBirthYear', {
        minBirthYear: `${minBirthYear}`,
      });
    }

    if (filterDto.hasPhoto) {
      query.andWhere('mainImage.id IS NOT NULL');
    }

    if (filterDto.verifiedOnly) {
      query.andWhere('user.isFaceVerified = :verified', { verified: true });
    }

    query.skip(page * limit).take(limit);

    return query.getMany();
  }

  async countFilteredUsers(
    filterDto: FilterUsersDto,
    currentUserId: number,
  ): Promise<number> {
    const currentUser = await this.userRepo.findOne({
      where: { id: currentUserId },
    });
    if (!currentUser) {
      throw new NotFoundException('کاربر یافت نشد');
    }
    if (currentUser.status !== 'active' || currentUser.isCompleted !== true) {
      throw new ForbiddenException('حساب کاربری برای جست‌وجوی کاربران فعال نیست');
    }
    const oppositeGender = currentUser.gender === 'women' ? 'men' : 'women';

    const query = this.userRepo
      .createQueryBuilder('user')
      .leftJoinAndSelect(
        'user.userImages',
        'mainImage',
        'mainImage.isMain = :isMain AND mainImage.approved = :approved AND mainImage.moderationStatus = :moderationStatus AND mainImage.aiAnalysisStatus = :aiAnalysisStatus AND mainImage.aiSafetyStatus IN (:...aiSafetyStatuses)',
        {
          isMain: true,
          approved: true,
          moderationStatus: 'approved',
          aiAnalysisStatus: 'completed',
          aiSafetyStatuses: ['clear', 'flagged'],
        },
      )
      .andWhere('user.gender = :oppositeGender', { oppositeGender })
      .andWhere('user.status = :status', { status: 'active' })
      .andWhere('user.isCompleted = :completed', { completed: true })
      .andWhere('user.id != :myId', { myId: currentUserId });

    const arrayFields = [
      'marital',
      'province',
      'city',
      'nationality',
      'education',
      'employment',
      'health',
      'religion',
    ];
    for (const key of arrayFields) {
      const value = filterDto[key];
      if (value && Array.isArray(value) && value.length > 0) {
        query.andWhere(`user.${key} IN (:...${key})`, { [key]: value });
      }
    }
    if (filterDto.minHeight)
      query.andWhere('user.height >= :minHeight', {
        minHeight: +filterDto.minHeight,
      });
    if (filterDto.maxHeight)
      query.andWhere('user.height <= :maxHeight', {
        maxHeight: +filterDto.maxHeight,
      });
    if (filterDto.minWeight)
      query.andWhere('user.weight >= :minWeight', {
        minWeight: +filterDto.minWeight,
      });
    if (filterDto.maxWeight)
      query.andWhere('user.weight <= :maxWeight', {
        maxWeight: +filterDto.maxWeight,
      });

    const currentYear = new Date().getFullYear();
    if (filterDto.minAge) {
      const maxBirthYear = currentYear - +filterDto.minAge;
      query.andWhere('user.birth_year <= :maxBirthYear', {
        maxBirthYear: `${maxBirthYear}`,
      });
    }
    if (filterDto.maxAge) {
      const minBirthYear = currentYear - +filterDto.maxAge;
      query.andWhere('user.birth_year >= :minBirthYear', {
        minBirthYear: `${minBirthYear}`,
      });
    }
    if (filterDto.hasPhoto) query.andWhere('mainImage.id IS NOT NULL');
    if (filterDto.verifiedOnly)
      query.andWhere('user.isFaceVerified = :verified', { verified: true });

    return query.getCount();
  }

  async findAllUsersExceptMe(myUserId: number): Promise<any[]> {
    const users = await this.userRepo
      .createQueryBuilder('user')
      .leftJoinAndSelect(
        'user.userImages',
        'images',
        'images.visibility = :visibility AND images.approved = :approved AND images.moderationStatus = :moderationStatus AND images.aiAnalysisStatus = :aiAnalysisStatus AND images.aiSafetyStatus IN (:...aiSafetyStatuses)',
        {
          visibility: 'public',
          approved: true,
          moderationStatus: 'approved',
          aiAnalysisStatus: 'completed',
          aiSafetyStatuses: ['clear', 'flagged'],
        },
      )
      .where('user.id != :myUserId', { myUserId })
      .andWhere('user.status = :status', { status: 'active' })
      .andWhere('user.isCompleted = :completed', { completed: true })
      .getMany();

    return users.map((user) => ({
      id: user.id,
      nickname: user.nickname,
      gender: user.gender,
      city: user.city,
      province: user.province,
      nationality: user.nationality,
      education: user.education,
      employment: user.employment,
      height: user.height,
      weight: user.weight,
      marital: user.marital,
      aboutme: user.aboutme,
      hobbies_self: user.hobbies_self,
      values_self: user.values_self,
      isCompleted: user.isCompleted,
      isFaceVerified: user.isFaceVerified,
      userImages: (user.userImages ?? []).map((image) => ({
        id: image.id,
        url: image.url,
        isMain: image.isMain,
        approved: image.approved,
        moderationStatus: image.moderationStatus,
        visibility: image.visibility,
      })),
    }));
  }
}

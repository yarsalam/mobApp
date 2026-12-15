import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UserEventService } from '../../user-event/user-event.service';
import { EventType } from 'src/user-event/type/event-type.enum';

const PROTECTED_PERSONALITY_METADATA_KEYS = [
  'personalityAssessment',
  'personalityMatchingConsent',
  'personalityTextAnalysis',
  'personalityTextAnalysisConsent',
] as const;

function sanitizeUserSuppliedMetadata(
  metadata: Record<string, any> | undefined,
): Record<string, any> | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return undefined;
  }
  const safe = { ...metadata };
  for (const key of PROTECTED_PERSONALITY_METADATA_KEYS) {
    delete safe[key];
  }
  return safe;
}

@Injectable()
export class UserCrudService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly userEventService: UserEventService,
  ) {}

  async findById(id: number): Promise<User | null> {
    return this.userRepo.findOne({
      where: { id },
      relations: ['userImages'],
    });
  }

  async findByPhone(phone: string): Promise<User | null> {
    return this.userRepo
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.phones', 'phones')
      .leftJoinAndSelect('user.userImages', 'userImages')
      .where('user.phone = :phone', { phone })
      .orWhere('phones.phone = :phone', { phone })
      .getOne();
  }

  async create(createUserDto: CreateUserDto): Promise<User> {
    const user = this.userRepo.create({
      ...createUserDto,
      metadata: sanitizeUserSuppliedMetadata(createUserDto.metadata),
    });
    return this.userRepo.save(user);
  }

  async update(
    id: number,
    updateUserDto: Record<string, any>,
  ): Promise<User | null> {
    try {
      const existingUser = await this.userRepo.findOneBy({ id });
      if (!existingUser) throw new NotFoundException('User not found');

      const safeUpdateData = { ...updateUserDto };
      // Metadata contains server-controlled consent and validation records.
      // Users must use dedicated consent endpoints and cannot submit metadata
      // through the general profile-update route.
      delete safeUpdateData.metadata;
      delete safeUpdateData.platform;
      delete safeUpdateData.recaptchaToken;

      const changedFields = Object.keys(safeUpdateData).filter(
        (key) => safeUpdateData[key] !== existingUser[key],
      );

      await this.userRepo.update(id, {
        ...safeUpdateData,
        updatedAt: new Date(),
      });

      const updatedUser = await this.userRepo.findOneBy({ id });

      if (changedFields.length > 0) {
        await this.userEventService.log({
          userId: id,
          type: EventType.PROFILE_UPDATE,
          metadata: { fields: changedFields, source: 'users_update' },
        });
      }

      return updatedUser;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException('Failed to update user');
    }
  }

  async completeRegistrationProfile(
    id: number,
    updateData: Record<string, any>,
  ): Promise<User | null> {
    const safeUpdateData = { ...updateData };
    delete safeUpdateData.metadata;
    delete safeUpdateData.platform;
    delete safeUpdateData.recaptchaToken;
    delete safeUpdateData.status;
    delete safeUpdateData.isCompleted;

    // One conditional UPDATE is the activation boundary. An admin status
    // change or another completion attempt makes this update affect zero rows.
    const result = await this.userRepo.update(
      { id, status: IsNull(), isCompleted: false },
      {
        ...safeUpdateData,
        status: 'active',
        isCompleted: true,
        updatedAt: new Date(),
      },
    );

    if (result.affected !== 1) return null;
    return this.userRepo.findOneBy({ id });
  }

  async updateDirect(id: number, dto: Record<string, any>): Promise<void> {
    const result = await this.userRepo.update(id, dto);
    if (result.affected === 0) throw new NotFoundException('User not found');
  }

  async findFullProfile(id: number): Promise<User> {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['userImages', 'devices'],
    });
    if (!user) throw new NotFoundException('کاربر یافت نشد');
    return user;
  }

  async findByIds(
    ids: number[],
    options?: { relations?: string[]; select?: string[] },
  ): Promise<User[]> {
    if (!ids.length) return [];
    return this.userRepo.find({
      where: { id: In(ids) },
      relations: options?.relations,
      select: options?.select as any,
    });
  }
}

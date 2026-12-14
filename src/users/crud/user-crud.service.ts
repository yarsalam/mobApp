import {
  Injectable,
  NotFoundException,
  InternalServerErrorException,
  HttpException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from '../entities/user.entity';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UserEventService } from '../../user-event/user-event.service';
import { EventType } from 'src/user-event/type/event-type.enum';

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
    const user = this.userRepo.create(createUserDto);
    return this.userRepo.save(user);
  }

  async update(
    id: number,
    updateUserDto: Record<string, any>,
  ): Promise<User | null> {
    try {
      const existingUser = await this.userRepo.findOneBy({ id });
      if (!existingUser) throw new NotFoundException('User not found');

      const safeUpdate = { ...updateUserDto };

      delete safeUpdate.platform;
      delete safeUpdate.recaptchaToken;

      const changedFields: string[] = [];

      for (const key of Object.keys(safeUpdate)) {
        if (
          (safeUpdate as any)[key] !==
          (existingUser as any)[key]
        ) {
          changedFields.push(key);
        }
      }

      await this.userRepo.update(id, {
        ...safeUpdate,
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

  async updateDirect(id: number, dto: Record<string, any>): Promise<void> {
    const result = await this.userRepo.update(id, dto);
    if (result.affected === 0) throw new NotFoundException('User not found');
  }

  async findFullProfile(id: number): Promise<User> {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: ['userImages'],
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

import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Report } from 'src/report-block/entities/report.entity';
import { DevicePhoneService } from 'src/auth/device-phone/device-phone.service';

export interface TrustContext {
  /** ۰–۱۰۰: اعتماد کاربر بر اساس هویت، پروفایل و سابقه ایمنی */
  trustScore: number;
  /** ۰–۱۰۰: ریسک دستگاه (چند حساب روی یک دستگاه، چند دستگاه روی یک شماره) */
  deviceRisk: number;
}

@Injectable()
export class TrustScoreService {
  private readonly logger = new Logger(TrustScoreService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Report)
    private readonly reportRepo: Repository<Report>,
    private readonly devicePhoneService: DevicePhoneService,
  ) {}

  /**
   * Trust فقط اعتبار هویت، تکمیل پروفایل و سابقه ایمنی است.
   * Like، Match و پیام معیار Trust نیستند؛ تعامل در Phase محاسبه می‌شود.
   */
  async calculateTrustScore(userId: number): Promise<number> {
    let score = 50;
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['phones', 'userImages'],
    });
    if (!user) return 0;

    if (user.phones?.some((p) => p.isVerified)) score += 10;
    const images = user.userImages ?? [];
    if (images.length >= 3) score += 10;
    else if (images.length > 0) score += 5;
    if (user.isVerified) score += 20;

    const accountAgeDays = Math.floor(
      (Date.now() - user.createdAt.getTime()) / (1000 * 60 * 60 * 24),
    );
    score += Math.min(10, accountAgeDays / 10);

    const reportCount = await this.reportRepo.count({
      where: { reportedUser: { id: userId } },
    });
    score -= reportCount * 5;

    return Math.max(0, Math.min(100, Math.round(score)));
  }

  /**
   * هر دو سمت ارتباط دستگاه بررسی می‌شوند:
   * چند دستگاه برای یک شماره و چند شماره روی هر device record.
   */
  async calculateDeviceRisk(userId: number): Promise<number> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['phones', 'devices'],
    });
    if (!user) return 50;

    let riskScore = 0;
    for (const phoneRecord of user.phones ?? []) {
      const phone = phoneRecord.phone;
      if (!phone) continue;
      const devicesPerPhone =
        await this.devicePhoneService.countUniqueDevices(phone);
      if (devicesPerPhone >= 5) riskScore += 50;
      else if (devicesPerPhone >= 3) riskScore += 30;
      else if (devicesPerPhone >= 2) riskScore += 10;
    }

    for (const device of user.devices ?? []) {
      const phonesPerDevice =
        await this.devicePhoneService.countUniquePhones(device.id);
      if (phonesPerDevice >= 5) riskScore += 50;
      else if (phonesPerDevice >= 3) riskScore += 30;
      else if (phonesPerDevice >= 2) riskScore += 10;
    }

    return Math.min(100, riskScore);
  }

  async getTrustContext(userId: number): Promise<TrustContext> {
    const [trustScore, deviceRisk] = await Promise.all([
      this.calculateTrustScore(userId),
      this.calculateDeviceRisk(userId),
    ]);
    return { trustScore, deviceRisk };
  }

  async getWeightedSuggestions(userId: number, candidates: any[]) {
    return candidates.map((c) => ({
      ...c,
      trustScore: c.user?.trustScore || 50,
      finalScore: c.score * (1 + (c.user?.trustScore || 50) / 100),
    }));
  }

  async applyTrustToBoost(
    userId: number,
    boostFactor: number,
  ): Promise<number> {
    const trustScore = await this.calculateTrustScore(userId);
    return boostFactor * (1 + trustScore / 100);
  }

  async getSEOBenefit(userId: number): Promise<number> {
    const trustScore = await this.calculateTrustScore(userId);
    if (trustScore > 80) return 1.5;
    if (trustScore > 50) return 1.2;
    return 1;
  }

  async shouldAutoBlock(userId: number): Promise<boolean> {
    return false;
  }

  async adminOverride(userId: number, score: number, reason: string) {
    await this.userRepo.update(userId, { trustScore: score });
    return { userId, score, reason, overriddenAt: new Date() };
  }
}

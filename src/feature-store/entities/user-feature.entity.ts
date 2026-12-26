import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('user_feature_snapshots')
export class UserFeatureSnapshot {
  /** Runtime-only Tier-C eligibility; never true for uncalibrated text estimates. */
  personalityMatchingEligible?: boolean;

  /** Runtime-only eligibility for the pairwise personality signal (Tier-C or consented text estimate). */
  personalitySignalEligible?: boolean;

  /** Runtime provenance; text estimates are explicitly non-calibrated. */
  personalitySignalType?: 'tier_c' | 'text_estimate_uncalibrated' | 'combined' | null;

  /** Current text-analysis consent epoch; used to prevent stale signal reuse. */
  personalitySignalConsentEpoch?: string | null;

  /** Axes with accepted evidence; text comparisons use only shared axes. */
  personalitySignalDimensions?: string[];

  /** Runtime-only questionnaire signal, independently gated for both users. */
  personalityQuestionnaireSignalEligible?: boolean;
  personalityQuestionnaireVector?: number[];
  personalityQuestionnaireDimensions?: string[];

  /** Runtime-only text signal, independently gated for both users. */
  personalityTextSignalEligible?: boolean;
  personalityTextVector?: number[];
  personalityTextDimensions?: string[];
  personalityTextSignalConsentEpoch?: string | null;

  @PrimaryColumn()
  userId: number;

  // ─────────────────────────────────────────────────────────────
  // Profile
  // ─────────────────────────────────────────────────────────────

  @Column({ type: 'json', nullable: true })
  profileVector?: number[];

  // ─────────────────────────────────────────────────────────────
  // Preference Memory
  // ─────────────────────────────────────────────────────────────

  /**
   * Preference قدیمی برای backward compatibility.
   *
   * در نسخه جدید:
   * positivePreferenceVector
   * negativePreferenceVector
   * منابع اصلی learning هستند.
   */
  @Column({ type: 'json', nullable: true })
  preferenceVector?: number[];

  /**
   * چیزهایی که کاربر دوست دارد.
   *
   * LIKE / SUPERLIKE / MATCH
   */
  @Column({ type: 'json', nullable: true })
  positivePreferenceVector?: number[];

  /**
   * چیزهایی که کاربر نمی‌خواهد.
   *
   * SKIP / BLOCK / REPORT
   */
  @Column({ type: 'json', nullable: true })
  negativePreferenceVector?: number[];

  /**
   * تعداد signalهای مثبت.
   *
   * برای confidence مدل استفاده می‌شود.
   */
  @Column({ type: 'int', default: 0 })
  positivePreferenceCount: number;

  /**
   * تعداد signalهای منفی.
   */
  @Column({ type: 'int', default: 0 })
  negativePreferenceCount: number;

  // ─────────────────────────────────────────────────────────────
  // Other feature segments
  // ─────────────────────────────────────────────────────────────

  @Column({ type: 'json', nullable: true })
  behaviorVector?: number[];

  @Column({ type: 'json', nullable: true })
  personalityVector?: number[];

  @Column({ type: 'json', nullable: true })
  geoVector?: number[];

  // ─────────────────────────────────────────────────────────────
  // Probabilities
  // ─────────────────────────────────────────────────────────────

  @Column({ type: 'float', default: 0 })
  avgLTV: number;

  @Column({ type: 'float', default: 0 })
  purchaseProbability: number;

  @Column({ type: 'float', default: 0 })
  responseProbability: number;

  @Column({ type: 'float', default: 0 })
  matchProbability: number;

  // ─────────────────────────────────────────────────────────────
  // Phase / Boost
  // ─────────────────────────────────────────────────────────────

  @Column({ length: 20, default: 'cold' })
  phase: string;

  @Column({ type: 'float', default: 0 })
  phaseScore: number;

  @Column({ type: 'int', default: 0 })
  boostStrength: number;

  @Column({ type: 'timestamp', nullable: true })
  boostExpiresAt?: Date;

  // ─────────────────────────────────────────────────────────────
  // Trust / Activity
  // ─────────────────────────────────────────────────────────────

  @Column({ type: 'float', default: 50 })
  trustScore: number;

  @Column({ type: 'int', default: 0 })
  retentionDays: number;

  @Column({ type: 'timestamp', nullable: true })
  lastSeenAt?: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

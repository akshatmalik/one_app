// 'Abandoned' = DNF (Did Not Finish) — you gave up on it, whether you drifted away or made a deliberate call.
// 'Pick Up Later' = an intentional pause, distinct from actively 'In Progress'. You plan to resume.
export type GameStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Wishlist' | 'Abandoned' | 'Pick Up Later';
export type ReleaseExcitement = 'interested' | 'excited' | 'must-play';

// ── Gaming Awards ──────────────────────────────────────────────

export type AwardPeriodType = 'week' | 'month' | 'quarter' | 'year';

export interface GameAward {
  id: string;
  category: string;       // e.g. 'game_of_week' | 'best_session' | 'disappointment_month'
  categoryLabel: string;  // e.g. 'Game of the Week'
  categoryIcon: string;   // e.g. '🎮'
  periodType: AwardPeriodType;
  periodKey: string;      // e.g. '2026-W07' | '2026-02' | '2026-Q1' | '2026'
  periodLabel: string;    // e.g. 'Feb 10–16' | 'February 2026' | 'Q1 2026' | '2026'
  awardedAt: string;      // ISO date
}

export type PurchaseSource = 'Steam' | 'PlayStation' | 'Xbox' | 'Nintendo' | 'Epic' | 'GOG' | 'Physical' | 'Other';

export type SubscriptionSource = 'PS Plus' | 'Game Pass' | 'Epic Free' | 'Prime Gaming' | 'Humble Choice' | 'Other';

// PS Plus tiers. Essential = the monthly games everyone gets. Extra adds the
// Game Catalog (hundreds of games, refreshed monthly). Premium adds Classics.
export type SubscriptionTier = 'Essential' | 'Extra' | 'Premium';

// Which kind of drop a subscription recommendation belongs to.
//   'monthly' — the headline monthly games (Essential, claim-to-keep)
//   'catalog' — titles added to the Extra/Premium Game Catalog that month
export type SubscriptionBucket = 'monthly' | 'catalog';

export type SessionMood = 'great' | 'good' | 'meh' | 'grind';
export type SessionContext = 'solo' | 'co-op' | 'online' | 'couch-co-op' | 'stream';
export type SessionVibe = 'wind-down' | 'competitive' | 'exploration' | 'story' | 'achievement-hunting' | 'social';

export interface PlayLog {
  id: string;
  date: string;
  hours: number;
  notes?: string;
  mood?: SessionMood;
  context?: SessionContext;
  vibe?: SessionVibe;
}

export interface ReviewMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  timestamp: string;
}

export interface Game {
  id: string;
  userId: string;
  name: string;
  price: number;
  hours: number; // Total hours (manual entry or sum of logs)
  expectedHours?: number; // Estimated hours to finish the game (manual or AI-looked-up) — used by Timeline Estimator
  rating: number; // 0 means unrated
  ratingConfirmed?: boolean; // Explicitly selected by the player
  status: GameStatus;
  platform?: string;
  genre?: string;
  franchise?: string; // Game franchise/series (e.g., "The Witcher", "Final Fantasy")
  purchaseSource?: PurchaseSource;
  purchaseQueueEntryId?: string;
  // Subscription/Free game tracking
  acquiredFree?: boolean; // Was this game acquired for free?
  originalPrice?: number; // Original value of the game (for calculating savings)
  subscriptionSource?: SubscriptionSource; // Which subscription service provided the game
  notes?: string;
  review?: string; // Personal review/thoughts about the game
  reviewMessages?: ReviewMessage[]; // Persistent review chat conversation
  datePurchased?: string;
  startDate?: string; // When you started playing
  endDate?: string; // When you finished/stopped
  playLogs?: PlayLog[]; // Individual play sessions
  thumbnail?: string; // Game thumbnail URL from RAWG API
  rawgId?: number; // Stable RAWG identity — avoids matching releases by title alone
  releaseDate?: string; // YYYY-MM-DD; undefined when the release is still TBA
  releaseDateStatus?: 'dated' | 'tba' | 'released' | 'delayed';
  releaseDateCheckedAt?: string;
  releaseDateSource?: 'rawg' | 'manual' | 'sample';
  releaseExcitement?: ReleaseExcitement;
  anticipationNote?: string;
  metacriticScore?: number;
  rawgRating?: number;
  awards?: GameAward[]; // User-given awards across all tiers
  isSpecial?: boolean; // Exceptional games the user loved despite any flaws
  playNotBefore?: string; // Earliest local play date (YYYY-MM-DD), empty to clear
  queuePosition?: number; // Position in "Up Next" queue (1 = next to play, 2 = after that, etc.)
  createdAt: string;
  updatedAt: string;
}

export interface GameMetrics {
  costPerHour: number;
  blendScore: number;
  normalizedCost: number;
  valueRating: 'Excellent' | 'Good' | 'Fair' | 'Poor';
  roi: number; // (ratingWeight * hours * 4.67) / price - Exponential rating weight favoring quality
  daysToComplete: number | null; // endDate - startDate
}

export interface AnalyticsSummary {
  // Counts
  totalGames: number;
  ownedCount: number;
  wishlistCount: number;
  completedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  abandonedCount: number;
  pickUpLaterCount: number;

  // Financial
  totalSpent: number;
  wishlistValue: number;
  backlogValue: number; // Value of unplayed games
  averagePrice: number;
  averageCostPerHour: number;
  totalDiscountSavings: number; // Sum of (originalPrice - price) for paid games
  averageDiscount: number; // Average discount % across all games with discounts

  // Time
  totalHours: number;
  averageHoursPerGame: number;
  averageRating: number;
  averageDaysToComplete: number | null;

  // Completion
  completionRate: number; // % of owned games completed

  // Highlights
  bestValue: { name: string; costPerHour: number } | null;
  worstValue: { name: string; costPerHour: number } | null;
  mostPlayed: { name: string; hours: number } | null;
  highestRated: { name: string; rating: number } | null;
  bestROI: { name: string; roi: number } | null;

  // By category
  spendingByGenre: Record<string, number>;
  spendingByPlatform: Record<string, number>;
  spendingBySource: Record<string, number>;
  spendingByYear: Record<string, number>;
  hoursByGenre: Record<string, number>;

  // Franchise stats
  spendingByFranchise: Record<string, number>;
  hoursByFranchise: Record<string, number>;
  gamesByFranchise: Record<string, number>;

  // Subscription/Free game stats
  freeGamesCount: number;
  totalSaved: number; // Sum of originalPrice for free games
  hoursBySubscription: Record<string, number>;
  savedBySubscription: Record<string, number>;
  gamesBySubscription: Record<string, number>;
}

export interface BudgetSettings {
  id: string;
  userId: string;
  year: number;
  yearlyBudget: number;
  createdAt: string;
  updatedAt: string;
}

export type GoalType = 'completion' | 'spending' | 'hours' | 'genre_variety' | 'backlog' | 'custom';
export type GoalStatus = 'active' | 'completed' | 'failed' | 'archived';

export interface GamingGoal {
  id: string;
  userId: string;
  title: string;
  description?: string;
  type: GoalType;
  targetValue: number;
  currentValue: number;
  unit: string; // "games", "dollars", "hours", "genres", etc.
  startDate: string;
  endDate: string;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface GameRepository {
  setUserId(userId: string): void;
  getAll(): Promise<Game[]>;
  getById(id: string): Promise<Game | null>;
  create(game: Omit<Game, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<Game>;
  update(id: string, updates: Partial<Game>): Promise<Game>;
  /**
   * Apply several game updates atomically/in one persist. Critical for queue
   * operations that shift multiple positions at once — running these as parallel
   * single updates clobbers localStorage (each call rewrites the whole array from
   * a stale snapshot) and is non-atomic on Firestore. A `changes` value of
   * `undefined` clears that field (e.g. removing a game from the queue).
   */
  updateMany(updates: Array<{ id: string; changes: Partial<Game> }>): Promise<void>;
  delete(id: string): Promise<void>;
}

// ── Game Recommendations ──────────────────────────────────────────

export type RecommendationStatus = 'suggested' | 'interested' | 'watching' | 'wishlisted' | 'played' | 'dismissed';

export type ReleaseWindow = 'this-month' | 'next-few-months' | 'later';

export type RecommendationCategory = 'hidden-gem' | 'popular-in-genre' | 'because-you-loved' | 'try-something-different' | 'general';

export interface GameRecommendation {
  id: string;
  userId: string;
  gameName: string;
  genre?: string;
  platform?: string;
  thumbnail?: string;
  metacritic?: number;
  rawgRating?: number;
  releaseDate?: string;
  rawgId?: number;
  releaseDateCheckedAt?: string;
  releaseDateSource?: 'rawg' | 'grounded-search' | 'sample';
  aiReason: string;           // "Why you'd love this" — personalized to user's library
  status: RecommendationStatus;
  isUpcoming?: boolean;       // true for unreleased/upcoming games
  releaseWindow?: ReleaseWindow; // Time bucket for upcoming games
  hypeScore?: number;         // 1-10 AI-generated match score for upcoming games
  releaseExcitement?: ReleaseExcitement;
  anticipationNote?: string;
  recommendationCategory?: RecommendationCategory; // Category for released game recommendations
  categoryContext?: string;   // e.g. "Because You Loved Elden Ring" — the specific game/context

  // ── Subscription free-games (PS Plus monthly games + Extra/Premium catalog) ──
  subscriptionService?: SubscriptionSource;          // e.g. 'PS Plus' — marks this as a subscription drop
  subscriptionTier?: SubscriptionTier;               // Essential | Extra | Premium
  subscriptionBucket?: SubscriptionBucket;           // 'monthly' (Essential games) | 'catalog' (Extra/Premium adds)
  catalogMonth?: string;                             // 'YYYY-MM' the drop belongs to
  sourceUrl?: string;                                // The post/page the AI search used to power this
  sourceTitle?: string;                              // Human-readable title of that source
  isTopPick?: boolean;                               // Personalization flagged this as a strong match for you
  estimatedPrice?: number;                           // Approx MSRP — drives "value claimed" savings

  suggestedAt: string;
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecommendationRepository {
  setUserId(userId: string): void;
  getAll(): Promise<GameRecommendation[]>;
  create(rec: Omit<GameRecommendation, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<GameRecommendation>;
  update(id: string, updates: Partial<GameRecommendation>): Promise<GameRecommendation>;
  delete(id: string): Promise<void>;
}

// ── Game Rating Comparisons (ELO Battle System) ────────────────────

export type RankingPeriod = 'week' | 'month' | 'quarter' | 'year' | 'all';

export type GameTier = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

/** Maps gameId → assigned tier for a given period */
export type TierAssignmentMap = Record<string, GameTier>;

export interface GameRanking {
  id: string;
  userId: string;
  gameId: string;
  period: RankingPeriod;
  periodKey: string; // e.g. '2026-02', '2026-W08', '2026-Q1', '2026', 'all'
  eloScore: number;  // default 1000
  wins: number;
  losses: number;
  battlesCount: number;
  lastBattleAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface RatingBattle {
  id: string;
  userId: string;
  period: RankingPeriod;
  periodKey: string;
  winnerId: string;
  loserId: string;
  winnerEloChange: number;
  loserEloChange: number;
  battleDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface RankingRepository {
  setUserId(userId: string): void;
  getForPeriod(period: RankingPeriod, periodKey: string): Promise<GameRanking[]>;
  upsert(data: Omit<GameRanking, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<GameRanking>;
  deleteForGame(gameId: string): Promise<void>;
}

export interface BattleRepository {
  setUserId(userId: string): void;
  getForPeriod(period: RankingPeriod, periodKey: string): Promise<RatingBattle[]>;
  getPairHistory(gameId1: string, gameId2: string): Promise<RatingBattle[]>;
  create(data: Omit<RatingBattle, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<RatingBattle>;
}

// ── Error Log ────────────────────────────────────────────────────────

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  message: string;
  context?: string; // e.g. 'saveRanking', 'loadBattles'
  stack?: string;
}

// ── Purchase Queue ────────────────────────────────────────────────

// Purchase intent — how committed you are to buying this game.
//   committed = counts toward the budget plan ("watching")
//   maybe     = soft interest, excluded from budget totals
//   deferred  = want it, but waiting for a discount/later — excluded from budget, home for deal alerts
export type PurchaseDecision = 'now' | 'sale' | 'discount' | 'deadline' | 'potential' | 'reconsider';
export type PurchaseIntent = 'committed' | 'maybe' | 'deferred';

export interface PriceObservation {
  date: string;   // YYYY-MM-DD
  price: number;
}

export interface PurchaseQueueEntry {
  id: string;
  userId: string;

  // Stable library and RAWG links, optional on legacy entries
  gameId?: string;
  rawgId?: number;
  gameName: string;
  thumbnail?: string;
  platform?: string;
  genre?: string;
  releaseDateOverride?: boolean; // Keep a manual Buy Queue date when Radar changes.
  releaseDate?: string;       // ISO date string from RAWG; undefined = TBA
  metacriticScore?: number;
  rawgRating?: number;

  // Purchase intent
  purchaseDecision?: PurchaseDecision;
  targetDiscountPercent?: number | null; // Percentage points. Null clears a prior percentage on a dollar edit.
  buyByDate?: string;
  offerEndsOn?: string;
  isDayOneBuy: boolean;       // Buy immediately on release / right now
  targetPrice?: number;       // "Buy it when it drops to $X"
  currentPrice?: number;      // Manually entered from PS Store / wherever
  msrpEstimate?: number;      // Expected full retail price
  notes?: string;

  // Queue management
  priority: number;           // Sort order — 1 = top

  // Status
  purchased: boolean;
  purchasedAt?: string;
  purchasePrice?: number;     // What you actually paid
  isMaybe?: boolean;          // Legacy soft-interest flag — superseded by `intent`, kept for migration
  intent?: PurchaseIntent;    // committed | maybe | deferred (defaults to committed when absent)
  priceHistory?: PriceObservation[];  // Manual price observations over time

  addedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseQueueRepository {
  setUserId(userId: string): void;
  getAll(): Promise<PurchaseQueueEntry[]>;
  create(entry: Omit<PurchaseQueueEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<PurchaseQueueEntry>;
  update(id: string, updates: Partial<PurchaseQueueEntry>): Promise<PurchaseQueueEntry>;
  delete(id: string): Promise<void>;
}

export interface TasteProfile {
  topGenres: string[];          // Ranked by hours × rating
  avoidGenres: string[];        // Low ratings or high abandonment
  platforms: string[];           // Platforms user plays on
  avgSessionHours: number;       // Average session length
  preferredGameLength: string;   // e.g., "20-40h"
  priceRange: string;            // e.g., "$15-$40"
  avgRating: number;
  topGames: Array<{ name: string; rating: number; hours: number; genre?: string }>;
  completionRate: number;
  favoriteGenreDetails: Array<{ genre: string; avgRating: number; avgHours: number; count: number }>;
}

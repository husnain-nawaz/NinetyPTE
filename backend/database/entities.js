import { AiEvaluations, CommunityRecordings, AdminAiConfig } from '../modules/ai-evaluation/aiEvaluation.entities.js';
import { DailyProgressStats, DailyStudyPlans, SkillAnalyticsSnapshots } from '../modules/analytics/analytics.entities.js';
import { User } from '../modules/auth/user.entity.js';
import { UserProfiles, PasswordResets, UserModerationEvents } from '../modules/auth/auth.entities.js';
import { BillingAccountLocks, MockPackUnlocks, PaymentConfirmations, ReferralRewards, SubscriptionPlans, UserSubscriptions } from '../modules/billing/billing.entities.js';
import { BlogPosts, PuckPageRecycleBin, PuckPages, SeoRedirectSettings, StudyToolsItems, StrategyVideos } from '../modules/cms/cms.entities.js';
import { DiscountCodeReservations, DiscountRedemptions, PromoCoupons, SystemDiscountOffers } from '../modules/discounts/discounts.entities.js';
import { JobApplicationRecycleBin, JobApplications, JobApplicationUpdates, JobBoardSetup, JobListingHistory, JobListings, JobResumes } from '../modules/jobs/jobs.entities.js';
import { AdminAuditLogs, AuthSecurityLogs, ApiWebhookLogs } from '../modules/logs/logs.entities.js';
import { MediaAssets } from '../modules/media/media.entities.js';
import { MockBlueprints, MockSessions, MockResponses, MockScoreReports, MockIssueReports } from '../modules/mock-tests/mockTests.entities.js';
import { UserNotifications, ContactMessages, ContactMessageEvents, SupportTickets } from '../modules/notifications/notifications.entities.js';
import { PaymentTransactions } from '../modules/payments/payments.entities.js';
import { PracticeAttempts, PracticeNotes, PracticeVocabWords, CommunityAnswers, CommunityReplies, QuestionIssueReports, QuestionAppearances, VoicePitchResults } from '../modules/practice/practice.entities.js';
import { ReferralProfiles, ReferralEvents, InstituteSalesLeads } from '../modules/promo/promo.entities.js';
import { Questions, QuestionBankTags, QuestionRecycleBin } from '../modules/question-bank/questionBank.entities.js';
import { DashboardRole, DashboardRoleAssignment } from '../modules/roles/roles.entities.js';
import { SupportAgent, SupportCase, SupportCaseCollaborator, SupportCaseEvent, SupportDailyTotal, SupportQuota } from '../modules/support/support.entities.js';
import { UiControls, AdminAnnouncements } from '../modules/ui-control/uiControl.entities.js';
import { ExamVoucherOrders, ExamVoucherStock, MockVouchers, VoucherNotifications } from '../modules/vouchers/vouchers.entities.js';
import { LearningDataResets, LearningRecoveryReferrals, LearningRecoveryDecisions } from '../modules/learning-data/learningData.entities.js';

export const entitiesByDatabase = {
  aiEval: [AiEvaluations, CommunityRecordings],
  admin: [AdminAiConfig, UiControls, AdminAnnouncements],
  stats: [DailyProgressStats, DailyStudyPlans, SkillAnalyticsSnapshots],
  auth: [User, UserProfiles, PasswordResets, UserModerationEvents, DashboardRole, DashboardRoleAssignment,
    SupportAgent, SupportCase, SupportCaseCollaborator, SupportCaseEvent, SupportDailyTotal, SupportQuota,
    LearningDataResets, LearningRecoveryReferrals, LearningRecoveryDecisions],
  billing: [SubscriptionPlans, UserSubscriptions, PaymentTransactions, ExamVoucherOrders, ExamVoucherStock, MockPackUnlocks, MockVouchers, VoucherNotifications,
    BillingAccountLocks, PaymentConfirmations, ReferralRewards],
  cms: [BlogPosts, JobApplicationRecycleBin, JobApplications, JobApplicationUpdates, JobBoardSetup, JobListingHistory, JobListings, JobResumes, PuckPageRecycleBin, PuckPages, SeoRedirectSettings, StudyToolsItems, StrategyVideos],
  logs: [AdminAuditLogs, AuthSecurityLogs, ApiWebhookLogs],
  media: [MediaAssets],
  mockCatalog: [MockBlueprints],
  mocks: [MockSessions, MockResponses, MockScoreReports, MockIssueReports],
  notify: [UserNotifications, ContactMessages, ContactMessageEvents, SupportTickets],
  practice: [PracticeAttempts, PracticeNotes, PracticeVocabWords, CommunityAnswers, CommunityReplies, QuestionIssueReports, QuestionAppearances, VoicePitchResults],
  promo: [ReferralProfiles, ReferralEvents, PromoCoupons, DiscountCodeReservations, DiscountRedemptions, SystemDiscountOffers, InstituteSalesLeads],
  qAcad: [Questions, QuestionBankTags, QuestionRecycleBin],
  qCore: [Questions, QuestionBankTags, QuestionRecycleBin],
};

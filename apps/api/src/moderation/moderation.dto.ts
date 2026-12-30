import { z } from 'zod';

const category = z.enum(['land', 'machinery', 'market', 'service']);
const cursor = z.string().max(200).optional();

export const CreateReport = z.object({
  targetType: z.enum(['listing', 'comment', 'user', 'message']),
  targetId: z.uuid(),
  reason: z.enum(['fraud', 'fake', 'sold', 'wrong_price', 'wrong_category', 'offensive', 'other']),
  note: z.string().trim().max(500).optional(),
});
export type CreateReportInput = z.infer<typeof CreateReport>;

export const CursorQuery = z.object({ cursor });
export type CursorQueryInput = z.infer<typeof CursorQuery>;

export const RejectListing = z.object({ reason: z.string().trim().min(1).max(300) });
export type RejectListingInput = z.infer<typeof RejectListing>;

export const ReportsQuery = z.object({ status: z.enum(['open', 'upheld', 'dismissed']).default('open'), cursor });
export type ReportsQueryInput = z.infer<typeof ReportsQuery>;

export const DecideReport = z.object({ upheld: z.boolean() });
export type DecideReportInput = z.infer<typeof DecideReport>;

const role = z.enum(['user', 'moderator', 'admin']);

export const AdminUsersQuery = z.object({
  q: z.string().trim().max(320).optional(),
  role: role.optional(),
  status: z.enum(['active', 'blocked']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor,
});
export type AdminUsersQueryInput = z.infer<typeof AdminUsersQuery>;

export const SetUserRole = z.object({ role });
export type SetUserRoleInput = z.infer<typeof SetUserRole>;

export const OtherGroupsQuery = z.object({ category: category.optional() });
export type OtherGroupsQueryInput = z.infer<typeof OtherGroupsQuery>;

export const CreateListingType = z.object({
  category,
  slug: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{1,47}$/),
  nameAz: z.string().trim().min(1).max(60),
  nameRu: z.string().trim().min(1).max(60),
  sort: z.number().int().min(0).max(32767).optional(),
});
export type CreateListingTypeInput = z.infer<typeof CreateListingType>;

export const MoveOtherGroup = z.object({
  category,
  normalizedText: z.string().trim().min(1).max(40),
  typeId: z.number().int().positive().max(32767),
});
export type MoveOtherGroupInput = z.infer<typeof MoveOtherGroup>;

export const VerificationsQuery = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).default('pending'),
  cursor,
});
export type VerificationsQueryInput = z.infer<typeof VerificationsQuery>;

export const DecideVerification = z.object({
  approved: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});
export type DecideVerificationInput = z.infer<typeof DecideVerification>;

export const VerificationImageSide = z.enum(['front', 'selfie']);
export type VerificationImageSideInput = z.infer<typeof VerificationImageSide>;

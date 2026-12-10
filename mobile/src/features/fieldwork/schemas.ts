import { z } from 'zod';

const isoDate = z
  .string()
  .min(1, 'Date is required')
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const dailyReportSchema = z.object({
  reportDate: isoDate,
});
export type DailyReportFormValues = z.infer<typeof dailyReportSchema>;

const clockTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Select a valid time').or(z.literal(''));

export const attendanceSchema = z.object({
  attendanceDate: isoDate,
  session: z.enum(['morning', 'evening']),
  signIn: clockTime,
  signOut: clockTime,
  hours: z
    .string()
    .optional()
    .refine((v) => !v || !Number.isNaN(Number(v)), 'Must be a number')
    .refine((v) => !v || (Number(v) >= 0.01 && Number(v) <= 24), 'Enter 0.01 to 24 hours'),
}).refine(({ signIn, signOut }) => (!signIn && !signOut) || Boolean(signIn && signOut && signOut > signIn), {
  path: ['signOut'],
  message: 'Enter both times, with sign-out after sign-in.',
});
export type AttendanceFormValues = z.infer<typeof attendanceSchema>;

export const consolidatedReportSchema = z.object({
  summary: z.string().min(1, 'Summary is required'),
});
export type ConsolidatedReportFormValues = z.infer<typeof consolidatedReportSchema>;

export const teamRequestSchema = z.object({
  agencyId: z.string().min(1, 'Select an agency'),
  facultySupervisorId: z.string().min(1, 'Select a faculty supervisor'),
  agencySupervisorId: z.string().min(1, 'Select an agency supervisor'),
  fieldworkComponentId: z.string().min(1, 'Select a fieldwork component'),
  fieldworkDescription: z.string().min(1, 'Describe the fieldwork'),
  startDate: isoDate,
});
export type TeamRequestFormValues = z.infer<typeof teamRequestSchema>;

export const feedbackSchema = z.object({
  feedbackDate: isoDate,
  feedback: z.string().min(1, 'Feedback is required'),
});
export type FeedbackFormValues = z.infer<typeof feedbackSchema>;

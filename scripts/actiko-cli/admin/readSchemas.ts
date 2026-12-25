import { z } from "zod";

// 表示に使う項目だけを確かめる。--json は検証前の応答をそのまま出す

const userSchema = z.object({
  id: z.string(),
  loginId: z.string(),
  name: z.string().nullable(),
  createdAt: z.string(),
});

const contactSchema = z.object({
  id: z.string(),
  email: z.string(),
  category: z.string().nullable(),
  body: z.string(),
  ipAddress: z.string(),
  userId: z.string().nullable(),
  createdAt: z.string(),
});

export const dashboardSchema = z.object({
  totalUsers: z.number(),
  totalContacts: z.number(),
  recentActionCount: z.number(),
  premiumUsers: z.number(),
  apm: z.object({
    totalRequests: z.number(),
    errorCount: z.number(),
    errorRate: z.number(),
    badRequestCount: z.number(),
    avgResponseTimeMs: z.number(),
  }),
  clientErrors: z.object({
    web: z.number(),
    ios: z.number(),
    android: z.number(),
  }),
});

export const userListSchema = z.object({
  items: z.array(userSchema),
  total: z.number(),
});

export const userDetailSchema = z.object({
  user: userSchema,
  subscription: z
    .object({
      plan: z.string(),
      status: z.string(),
      paymentProvider: z.string().nullable(),
      currentPeriodStart: z.string().nullable(),
      currentPeriodEnd: z.string().nullable(),
    })
    .nullable(),
  subscriptionHistory: z.array(
    z.object({
      eventType: z.string(),
      plan: z.string(),
      status: z.string(),
      source: z.string(),
      createdAt: z.string(),
    }),
  ),
});

export const contactListSchema = z.object({
  items: z.array(contactSchema),
  total: z.number(),
});

export const contactDetailSchema = contactSchema;

export const clientErrorsSchema = z.array(
  z.object({
    timestamp: z.string(),
    errorType: z.string(),
    message: z.string(),
    platform: z.string(),
    screen: z.string(),
  }),
);

export const apiErrorsSchema = z.array(
  z.object({
    timestamp: z.string(),
    method: z.string(),
    path: z.string(),
    status: z.number(),
    error: z.string(),
    durationMs: z.number(),
  }),
);

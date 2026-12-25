import type { QueryExecutor } from "@backend/infra/rdb/drizzle";
import { hashWithSHA256 } from "@backend/lib/hash";
import { adminCliLoginCodes } from "@infra/drizzle/schema";
import { and, eq, gt, isNull } from "drizzle-orm";

import { createOpaqueToken } from "./adminOpaqueToken";

export type AdminCliLoginCodeRepository = {
  createAdminCliLoginCode: (params: {
    email: string;
    name: string;
    codeChallenge: string;
    expiresAt: Date;
  }) => Promise<string>;
  consumeAdminCliLoginCode: (
    code: string,
    codeChallenge: string,
    now: Date,
  ) => Promise<{ email: string; name: string } | undefined>;
};

export function newAdminCliLoginCodeRepository(
  db: QueryExecutor,
): AdminCliLoginCodeRepository {
  return {
    async createAdminCliLoginCode(params) {
      const code = createOpaqueToken();
      await db
        .insert(adminCliLoginCodes)
        .values({ ...params, codeHash: await hashWithSHA256(code) });
      return code;
    },

    // 検証と消費を 1 つの UPDATE で行い、同時に交換されても 1 回だけ成功させる
    async consumeAdminCliLoginCode(code, codeChallenge, now) {
      const [row] = await db
        .update(adminCliLoginCodes)
        .set({ consumedAt: now })
        .where(
          and(
            eq(adminCliLoginCodes.codeHash, await hashWithSHA256(code)),
            eq(adminCliLoginCodes.codeChallenge, codeChallenge),
            isNull(adminCliLoginCodes.consumedAt),
            gt(adminCliLoginCodes.expiresAt, now),
          ),
        )
        .returning();
      return row ? { email: row.email, name: row.name } : undefined;
    },
  };
}

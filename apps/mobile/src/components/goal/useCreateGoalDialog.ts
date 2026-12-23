import { useMemo, useState } from "react";

import { createUseCreateGoalDialog } from "@packages/frontend-shared/hooks/useCreateGoalDialog";
import { useTranslation } from "@packages/i18n";

import type { Activity } from "./types";

export const useCreateGoalDialog = createUseCreateGoalDialog<Activity>({
  react: { useState, useMemo },
  useTranslation,
});

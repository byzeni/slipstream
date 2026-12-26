import { CloseIcon, ServerIcon, SuccessIcon, WarningIcon } from "~/ui/icons.ts";

/** The icon of each kind of issue. */
export const issueGlyphs = {
  server: ServerIcon,
  failed: CloseIcon,
  warning: WarningIcon,
  check: SuccessIcon,
} as const;

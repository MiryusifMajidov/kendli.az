import { UNIT_LABEL_AZ, type Unit } from "@sifte/shared";
import { UNIT_LABEL_RU } from "@/i18n/account";

export function unitLabel(unit: string | null, lang: "az" | "ru"): string | null {
  if (!unit) return null;
  return lang === "ru" ? UNIT_LABEL_RU[unit] ?? unit : UNIT_LABEL_AZ[unit as Unit] ?? unit;
}

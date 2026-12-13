import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "wheat";
type Size = "md" | "lg" | "sm";

const VARIANT: Record<Variant, string> = {
  primary: "bg-field text-white hover:bg-field-dark disabled:bg-line-strong disabled:text-muted",
  secondary: "border-[1.5px] border-line-strong bg-white text-ink hover:bg-ground",
  danger: "bg-danger text-white hover:opacity-90",
  ghost: "text-field hover:bg-field-soft",
  wheat: "bg-wheat text-ink hover:brightness-95",
};
const SIZE: Record<Size, string> = { sm: "h-10 px-4 text-sm", md: "h-12 px-5 text-base", lg: "h-14 px-6 text-lg" };

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `inline-flex items-center justify-center gap-2 rounded-2xl font-bold transition active:scale-[0.98] disabled:cursor-not-allowed ${VARIANT[variant]} ${SIZE[size]} ${extra}`;
}

export function Button({ variant, size, className = "", ...props }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({ variant, size, className = "", href, children }: { variant?: Variant; size?: Size; className?: string; href: string; children: ReactNode }) {
  return <Link href={href} className={buttonClass(variant, size, className)}>{children}</Link>;
}

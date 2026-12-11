"use client";

import { MessageSquareText } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { useEnquiry, type EnquiryPrefill } from "./EnquiryContext";

export function EnquireButton({
  label = "Enquire now",
  prefill,
  variant = "primary",
  size = "md",
  className,
  icon = true,
}: {
  label?: string;
  prefill?: EnquiryPrefill;
  variant?: Parameters<typeof buttonClass>[0];
  size?: Parameters<typeof buttonClass>[1];
  className?: string;
  icon?: boolean;
}) {
  const { open } = useEnquiry();
  return (
    <button type="button" onClick={() => open(prefill)} className={buttonClass(variant, size, className)}>
      {icon && <MessageSquareText className="size-4" />}
      {label}
    </button>
  );
}

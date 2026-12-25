"use client";

import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  InfoCircleIcon,
  OctagonXIcon,
  SpinnerIcon,
} from "@/components/icons";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: <CheckCircleIcon active className="size-4 text-status-ok-text" />,
        info: <InfoCircleIcon className="size-4 text-primary" />,
        warning: (
          <AlertTriangleIcon className="size-4 text-status-warn-text" />
        ),
        error: <OctagonXIcon className="size-4 text-status-danger-text" />,
        loading: <SpinnerIcon className="size-4 animate-spin text-primary" />,
      }}
      style={
        {
          "--normal-bg": "var(--surface)",
          "--normal-text": "var(--ink-primary)",
          "--normal-border": "var(--border-strong)",
          "--border-radius": "0.875rem",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast font-sans text-sm shadow-overlay border border-border-strong",
          actionButton:
            "!bg-blue-soft !text-primary !font-semibold !rounded-lg !px-3 !min-h-[32px]",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };

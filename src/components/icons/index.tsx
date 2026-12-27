import type { SVGProps } from "react";
import { cn } from "@/lib/utils";

export interface PinjamIconProps extends SVGProps<SVGSVGElement> {
  active?: boolean;
  strokeWidth?: number;
}

const BASE_ICON_CLASS = "inline-block shrink-0 transition-transform duration-200";

function iconSvgProps(
  className: string | undefined,
  props: SVGProps<SVGSVGElement>,
) {
  return {
    viewBox: "0 0 24 24",
    fill: "none",
    xmlns: "http://www.w3.org/2000/svg",
    "aria-hidden": props["aria-label"] ? undefined : true,
    className: cn(BASE_ICON_CLASS, className),
    ...props,
  };
}

/* ==========================================================================
   1. NAVIGATION ICONS (Idle Outline vs Active Solid/Duotone)
   ========================================================================== */

export function CatalogIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      {active ? (
        <>
          <rect x="3" y="3" width="8" height="8" rx="2.4" fill="currentColor" />
          <rect
            x="13"
            y="3"
            width="8"
            height="8"
            rx="2.4"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <rect
            x="3"
            y="13"
            width="8"
            height="8"
            rx="2.4"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <rect x="13" y="13" width="8" height="8" rx="2.4" fill="currentColor" />
        </>
      ) : (
        <>
          <rect
            x="3.5"
            y="3.5"
            width="7.2"
            height="7.2"
            rx="2"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <rect
            x="13.3"
            y="3.5"
            width="7.2"
            height="7.2"
            rx="2"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <rect
            x="3.5"
            y="13.3"
            width="7.2"
            height="7.2"
            rx="2"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <rect
            x="13.3"
            y="13.3"
            width="7.2"
            height="7.2"
            rx="2"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
        </>
      )}
    </svg>
  );
}

export function ReturnIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      {active ? (
        <>
          <rect
            x="3.5"
            y="4"
            width="17"
            height="16"
            rx="3.2"
            fill="currentColor"
          />
          <path
            d="M3.5 9.2H20.5"
            stroke="var(--surface)"
            strokeWidth="1.8"
          />
          <path
            d="M8.6 14.7L10.9 17L15.6 12.2"
            stroke="var(--surface)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <path
            d="M5.5 11.2V17C5.5 18.6 6.8 19.8 8.4 19.8H16.6C18.2 19.8 19.5 18.6 19.5 17V7.4C19.5 5.8 18.2 4.5 16.6 4.5H10.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14.5 15.2V12.8C14.5 10.6 12.7 8.8 10.5 8.8H4.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d="M7.5 5.8L4.5 8.8L7.5 11.8"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function DonateIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      {active ? (
        <>
          <path
            d="M4.5 9.5H19.5V17.6C19.5 19.2 18.2 20.5 16.6 20.5H7.4C5.8 20.5 4.5 19.2 4.5 17.6V9.5Z"
            fill="currentColor"
          />
          <rect
            x="3"
            y="5.2"
            width="18"
            height="4.4"
            rx="1.6"
            fill="currentColor"
            fillOpacity="0.28"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <path
            d="M12 12.2V17.6M9.3 14.9H14.7"
            stroke="var(--surface)"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <rect
            x="3.2"
            y="5.2"
            width="17.6"
            height="4.2"
            rx="1.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <path
            d="M5 9.4V17.5C5 18.9 6.1 20 7.5 20H16.5C17.9 20 19 18.9 19 17.5V9.4"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
          <path
            d="M12 12.3V17.3M9.5 14.8H14.5"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function AccountIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      {active ? (
        <>
          <circle cx="12" cy="8.2" r="4.1" fill="currentColor" />
          <path
            d="M4.6 19.6C5.3 15.9 8.3 13.8 12 13.8C15.7 13.8 18.7 15.9 19.4 19.6C19.5 20.1 19.1 20.5 18.6 20.5H5.4C4.9 20.5 4.5 20.1 4.6 19.6Z"
            fill="currentColor"
            fillOpacity="0.32"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle
            cx="12"
            cy="8.2"
            r="3.8"
            stroke="currentColor"
            strokeWidth={strokeWidth}
          />
          <path
            d="M5 19.6C5.8 16.2 8.5 14.2 12 14.2C15.5 14.2 18.2 16.2 19 19.6"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

export function HistoryIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M4.5 12A7.8 7.8 0 1 0 6.8 6.5L4.5 8.8"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 4.8V8.8H8.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.3 8.2V12.4L15.3 14.1"
        stroke="currentColor"
        strokeWidth={active ? 2.1 : strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ==========================================================================
   2. CATEGORY ICONS (1-Tap Catalog Strip, Idle Outline vs Active Duotone)
   ========================================================================== */

export function AllItemsIcon({
  active = false,
  strokeWidth = 1.85,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <rect
        x="4"
        y="4.2"
        width="16"
        height="4.6"
        rx="1.8"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.2 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <rect
        x="4"
        y="10.8"
        width="16"
        height="4.6"
        rx="1.8"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.12 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M5.5 19.6H18.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M8.5 15.4V19.6M15.5 15.4V19.6"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ElectronicsIcon({
  active = false,
  strokeWidth = 1.85,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M9 3.5V7.5M15 3.5V7.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M7 7.5H17V11.2C17 14 14.8 16.2 12 16.2C9.2 16.2 7 14 7 11.2V7.5Z"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M12 16.2V18.5C12 19.8 13 20.5 14.3 20.5H17"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function StationeryIcon({
  active = false,
  strokeWidth = 1.85,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M15.8 4.4L19.6 8.2L9.4 18.4L4.5 19.5L5.6 14.6L15.8 4.4Z"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M13.6 6.6L17.4 10.4"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M13.5 19.5H20"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DailyGearIcon({
  active = false,
  strokeWidth = 1.85,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M3.5 12.2C3.9 7.6 7.5 4.2 12 4.2C16.5 4.2 20.1 7.6 20.5 12.2H3.5Z"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M12 4.2V2.8M12 12.2V18.4C12 19.7 13 20.6 14.2 20.6C15.3 20.6 16.2 19.8 16.2 18.7"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MiscBoxIcon({
  active = false,
  strokeWidth = 1.85,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M12 3.5L19.8 7.6V16.4L12 20.5L4.2 16.4V7.6L12 3.5Z"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.14 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M4.2 7.6L12 11.8L19.8 7.6M12 11.8V20.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ==========================================================================
   3. CONTROLS & INTERACTIVE ACTION ICONS
   ========================================================================== */

export function SearchIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <circle
        cx="10.8"
        cy="10.8"
        r="6.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M15.7 15.7L20 20"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FilterSlidersIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M4 7H20M4 12H20M4 17H20"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <circle
        cx="9"
        cy="7"
        r="2.2"
        fill="var(--surface)"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        style={{ transform: active ? "translateX(6px)" : "translateX(0px)" }}
        className="transition-transform duration-300 ease-out"
      />
      <circle
        cx="15"
        cy="12"
        r="2.2"
        fill="var(--surface)"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        style={{ transform: active ? "translateX(-6px)" : "translateX(0px)" }}
        className="transition-transform duration-300 ease-out"
      />
      <circle
        cx="10"
        cy="17"
        r="2.2"
        fill="var(--surface)"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        style={{ transform: active ? "translateX(4px)" : "translateX(0px)" }}
        className="transition-transform duration-300 ease-out"
      />
    </svg>
  );
}

export function SortIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M4.5 7H15.5M4.5 12H12.5M4.5 17H9.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M17.5 11V18M17.5 18L15 15.5M17.5 18L20 15.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GridViewIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <rect
        x="3.5"
        y="3.5"
        width="7"
        height="7"
        rx="1.8"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <rect
        x="13.5"
        y="3.5"
        width="7"
        height="7"
        rx="1.8"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <rect
        x="3.5"
        y="13.5"
        width="7"
        height="7"
        rx="1.8"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <rect
        x="13.5"
        y="13.5"
        width="7"
        height="7"
        rx="1.8"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
    </svg>
  );
}

export function ListViewIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <rect
        x="3.5"
        y="5"
        width="4.5"
        height="4.5"
        rx="1.2"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.2 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <rect
        x="3.5"
        y="14.5"
        width="4.5"
        height="4.5"
        rx="1.2"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.2 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M11 7.2H20.5M11 16.8H20.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BagIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M5.5 8.5H18.5L19.6 18.2C19.7 19.3 18.8 20.2 17.7 20.2H6.3C5.2 20.2 4.3 19.3 4.4 18.2L5.5 8.5Z"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M8.8 8.5V6.8C8.8 5 10.2 3.6 12 3.6C13.8 3.6 15.2 5 15.2 6.8V8.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PinLocationIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M12 20.5C12 20.5 18 15.2 18 10.2C18 6.8 15.3 4 12 4C8.7 4 6 6.8 6 10.2C6 15.2 12 20.5 12 20.5Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="10.2" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function PlusIcon({
  strokeWidth = 2.1,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M12 5.2V18.8M5.2 12H18.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MinusIcon({
  strokeWidth = 2.1,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M5.5 12H18.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CloseIcon({
  strokeWidth = 2,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M6.5 6.5L17.5 17.5M17.5 6.5L6.5 17.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CheckIcon({
  strokeWidth = 2.2,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M5.2 12.6L9.8 17.2L18.8 7.4"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CopyIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <rect
        x="8.5"
        y="8.5"
        width="11"
        height="11.5"
        rx="2.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M15.5 8.5V6.2C15.5 5 14.5 4 13.3 4H6.2C5 4 4 5 4 6.2V13.3C4 14.5 5 15.5 6.2 15.5H8.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TrashIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M4.5 7H19.5M9.2 4.2H14.8M7 7L7.8 18.2C7.9 19.3 8.8 20.1 9.9 20.1H14.1C15.2 20.1 16.1 19.3 16.2 18.2L17 7"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.4 10.8V16.2M13.6 10.8V16.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BackArrowIcon({
  strokeWidth = 2,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M19 12H5.5M5.5 12L11 6.5M5.5 12L11 17.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RefreshIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M19.2 12A7.2 7.2 0 1 1 17.1 6.9L19.5 9.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 4.8V9.2H15.1"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CameraIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M4.2 8.8C4.2 7.6 5.2 6.6 6.4 6.6H8.2L9.6 4.6H14.4L15.8 6.6H17.6C18.8 6.6 19.8 7.6 19.8 8.8V17.2C19.8 18.4 18.8 19.4 17.6 19.4H6.4C5.2 19.4 4.2 18.4 4.2 17.2V8.8Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12.8"
        r="3.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
    </svg>
  );
}

export function ImageAddIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M19.5 11.8V17.4C19.5 18.6 18.5 19.6 17.3 19.6H6.7C5.5 19.6 4.5 18.6 4.5 17.4V6.8C4.5 5.6 5.5 4.6 6.7 4.6H12.4"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M5.2 16.8L9.6 12.6L13 15.8L15.2 13.7L18.8 17.1"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 4.5V9.5M15 7H20"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SignOutIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M10.5 4.5H6.5C5.4 4.5 4.5 5.4 4.5 6.5V17.5C4.5 18.6 5.4 19.5 6.5 19.5H10.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M15.5 8.2L19.5 12L15.5 15.8M19.2 12H10"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ExternalLinkIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M14.2 4.8H19.2V9.8M19 5L11.2 12.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 13.8V17.4C18 18.5 17.1 19.4 16 19.4H6.6C5.5 19.4 4.6 18.5 4.6 17.4V8C4.6 6.9 5.5 6 6.6 6H10.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MailIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <rect
        x="3.5"
        y="5.5"
        width="17"
        height="13"
        rx="2.6"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M4.8 7.3L12 12.6L19.2 7.3"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IdCardIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <rect
        x="3.5"
        y="5.5"
        width="17"
        height="13"
        rx="2.6"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <circle
        cx="9"
        cy="10.8"
        r="1.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M6.4 15.6C6.9 14.3 7.8 13.7 9 13.7C10.2 13.7 11.1 14.3 11.6 15.6"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M14 10.2H17.6M14 13.8H16.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ChevronDownIcon({
  strokeWidth = 2,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M6.5 9.2L12 14.8L17.5 9.2"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChevronUpIcon({
  strokeWidth = 2,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M6.5 14.8L12 9.2L17.5 14.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ==========================================================================
   4. STATUS & TIME ICONS
   ========================================================================== */

export function AlertCircleIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M12 8.2V12.6"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <circle cx="12" cy="15.8" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function AlertTriangleIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M10.5 4.8C11.2 3.6 12.8 3.6 13.5 4.8L20.3 16.9C21 18.1 20.1 19.6 18.7 19.6H5.3C3.9 19.6 3 18.1 3.7 16.9L10.5 4.8Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M12 9.6V13.4"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.4" r="1.05" fill="currentColor" />
    </svg>
  );
}

export function CheckCircleIcon({
  active = false,
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <circle
        cx="12"
        cy="12"
        r="8.5"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.14 : 0}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M8.6 12.2L10.9 14.5L15.6 9.6"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function InfoCircleIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <circle cx="12" cy="8.4" r="1.05" fill="currentColor" />
      <path
        d="M12 11.4V15.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function OctagonXIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M8.5 3.6H15.5L20.4 8.5V15.5L15.5 20.4H8.5L3.6 15.5V8.5L8.5 3.6Z"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <path
        d="M9.2 9.2L14.8 14.8M14.8 9.2L9.2 14.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ClockIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M12 7.5V12.2L15.2 14"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CalendarClockIcon({
  strokeWidth = 1.9,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <path
        d="M8 3.6V6.4M16 3.6V6.4M4 9.2H20"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path
        d="M11.6 19.6H6.5C5.1 19.6 4 18.5 4 17.1V7.5C4 6.1 5.1 5 6.5 5H17.5C18.9 5 20 6.1 20 7.5V11"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <circle
        cx="16.8"
        cy="16.8"
        r="3.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <path
        d="M16.8 15V16.9L18.1 17.7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SpinnerIcon({
  strokeWidth = 2.1,
  className,
  ...props
}: PinjamIconProps) {
  return (
    <svg {...iconSvgProps(className, props)}>
      <circle
        cx="12"
        cy="12"
        r="8.2"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth={strokeWidth}
      />
      <path
        d="M20.2 12A8.2 8.2 0 0 0 12 3.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  );
}

"use client";

import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { CloseIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

interface SheetSwipeContextValue {
  canSwipe: boolean;
  onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => void;
}

const SheetSwipeContext = React.createContext<SheetSwipeContextValue | null>(
  null,
);

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  style,
  ...props
}: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      style={style}
      className={cn(
        "fixed inset-0 z-50 bg-backdrop-scrim transition-opacity duration-200 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

const INTERACTIVE_DRAG_IGNORE =
  'button, a, input, textarea, select, [role="button"], [data-no-swipe="true"]';

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  swipeToDismiss = side === "bottom",
  disableSwipe = false,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
  swipeToDismiss?: boolean;
  disableSwipe?: boolean;
}) {
  const hiddenCloseRef = React.useRef<HTMLButtonElement>(null);
  const [dragOffset, setDragOffset] = React.useState(0);
  const [isDragging, setIsDragging] = React.useState(false);
  const [isSnappingBack, setIsSnappingBack] = React.useState(false);
  const dragStartRef = React.useRef<{
    pointerId: number;
    y: number;
    time: number;
  } | null>(null);

  const canSwipe = side === "bottom" && swipeToDismiss && !disableSwipe;

  const handlePointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!canSwipe) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest(INTERACTIVE_DRAG_IGNORE)) {
        return;
      }
      dragStartRef.current = {
        pointerId: event.pointerId,
        y: event.clientY,
        time: performance.now(),
      };
      setIsSnappingBack(false);
      setIsDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [canSwipe],
  );

  const handlePointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = dragStartRef.current;
      if (!start || start.pointerId !== event.pointerId) {
        return;
      }
      const deltaY = event.clientY - start.y;
      setDragOffset(Math.max(0, deltaY));
    },
    [],
  );

  const finishDrag = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = dragStartRef.current;
      if (!start || start.pointerId !== event.pointerId) {
        return;
      }
      const deltaY = Math.max(0, event.clientY - start.y);
      const elapsed = Math.max(1, performance.now() - start.time);
      const velocity = deltaY / elapsed;

      dragStartRef.current = null;
      setIsDragging(false);

      if (deltaY > 92 || (deltaY > 40 && velocity > 0.45)) {
        setDragOffset(0);
        setIsSnappingBack(false);
        hiddenCloseRef.current?.click();
        return;
      }

      if (deltaY > 0) {
        setIsSnappingBack(true);
        setDragOffset(0);
      }
    },
    [],
  );

  const swipeContextValue = React.useMemo<SheetSwipeContextValue>(
    () => ({
      canSwipe,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    }),
    [canSwipe, handlePointerDown, handlePointerMove, finishDrag],
  );

  const backdropStyle =
    isDragging && dragOffset > 0
      ? {
          opacity: Math.max(0.15, 1 - dragOffset / 320),
          transition: "none",
        }
      : undefined;

  const popupStyle =
    isDragging && dragOffset > 0
      ? {
          transform: `translateY(${dragOffset}px)`,
          transition: "none",
        }
      : isSnappingBack
        ? {
            transform: "translateY(0px)",
            transition: "transform 280ms var(--ease-out-expo)",
          }
        : undefined;

  return (
    <SheetPortal>
      <SheetOverlay style={backdropStyle} />
      <SheetSwipeContext.Provider value={swipeContextValue}>
        <SheetPrimitive.Popup
          data-slot="sheet-content"
          data-side={side}
          style={popupStyle}
          onTransitionEnd={(event) => {
            if (isSnappingBack && event.propertyName === "transform") {
              setIsSnappingBack(false);
            }
          }}
          className={cn(
            "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-overlay transition duration-300 ease-[var(--ease-out-expo)] data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-16 data-[side=bottom]:data-starting-style:translate-y-16 data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
            className,
          )}
          {...props}
        >
          <SheetPrimitive.Close
            ref={hiddenCloseRef}
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
          {canSwipe && (
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              aria-hidden="true"
              className="flex w-full shrink-0 touch-none cursor-grab items-center justify-center pt-2.5 pb-1 active:cursor-grabbing"
            >
              <span className="h-1.5 w-11 rounded-full bg-border-strong transition-colors hover:bg-ink-muted" />
            </div>
          )}
          {children}
          {showCloseButton && (
            <SheetPrimitive.Close
              data-slot="sheet-close"
              render={
                <Button
                  variant="ghost"
                  className="absolute top-3 right-3 min-h-[44px] min-w-[44px] rounded-full"
                  size="icon-sm"
                />
              }
            >
              <CloseIcon className="size-4" />
              <span className="sr-only">Tutup</span>
            </SheetPrimitive.Close>
          )}
        </SheetPrimitive.Popup>
      </SheetSwipeContext.Provider>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  const swipe = React.useContext(SheetSwipeContext);
  return (
    <div
      data-slot="sheet-header"
      onPointerDown={swipe?.canSwipe ? swipe.onPointerDown : undefined}
      onPointerMove={swipe?.canSwipe ? swipe.onPointerMove : undefined}
      onPointerUp={swipe?.canSwipe ? swipe.onPointerUp : undefined}
      onPointerCancel={swipe?.canSwipe ? swipe.onPointerCancel : undefined}
      className={cn(
        "flex flex-col gap-0.5 p-4",
        swipe?.canSwipe && "touch-none select-none cursor-grab active:cursor-grabbing",
        className,
      )}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "font-heading text-base font-medium text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};

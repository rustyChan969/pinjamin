import { CheckIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

export interface StepProgressProps {
  steps: readonly string[];
  currentStep: number;
  className?: string;
}

export function StepProgress({
  steps,
  currentStep,
  className,
}: StepProgressProps) {
  return (
    <nav aria-label="Tahapan proses" className={cn("w-full", className)}>
      <ol className="flex items-center justify-between gap-2">
        {steps.map((label, index) => {
          const stepNumber = index + 1;
          const isCompleted = index < currentStep;
          const isCurrent = index === currentStep;
          const isLast = index === steps.length - 1;

          return (
            <li
              key={label}
              aria-current={isCurrent ? "step" : undefined}
              className={cn("flex items-center gap-2", !isLast && "flex-1")}
            >
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors",
                    isCompleted
                      ? "bg-status-ok-text text-surface"
                      : isCurrent
                        ? "bg-primary text-primary-foreground"
                        : "bg-surface-subtle text-ink-muted",
                  )}
                >
                  {isCompleted ? (
                    <CheckIcon className="size-3.5" strokeWidth={2.5} />
                  ) : (
                    stepNumber
                  )}
                </span>
                <span
                  className={cn(
                    "text-xs whitespace-nowrap transition-colors",
                    isCurrent
                      ? "font-bold text-ink-primary"
                      : isCompleted
                        ? "font-semibold text-status-ok-text"
                        : "font-medium text-ink-muted",
                  )}
                >
                  {label}
                </span>
              </div>
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-[2px] flex-1 rounded-full transition-colors",
                    isCompleted ? "bg-status-ok-text/60" : "bg-border",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

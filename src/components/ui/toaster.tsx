"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { getSvgPath } from "figma-squircle";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Toaster as Sonner,
  toast as sonner,
  type ExternalToast,
  type ToasterProps,
} from "sonner";
import { cn } from "@/lib/utils";

export type ToastType =
  | "default"
  | "success"
  | "error"
  | "warning"
  | "info"
  | "loading";

export type ToastAction = {
  label: string;
  onClick: () => void;
};

type SonnerStyling =
  | "icon"
  | "richColors"
  | "invert"
  | "closeButton"
  | "unstyled"
  | "classNames"
  | "descriptionClassName"
  | "cancel"
  | "cancelButtonStyle"
  | "actionButtonStyle";

export type ToastOptions = Omit<
  ExternalToast,
  SonnerStyling | "description" | "action"
> & {
  description?: ReactNode;
  action?: ToastAction;
};

export type ToastPromiseMessages<T> = {
  loading: ReactNode;
  success: ReactNode | ((data: T) => ReactNode);
  error: ReactNode | ((error: unknown) => ReactNode);
};

const PADDING = 10;
const TILE = 36;
const TILE_RADIUS = 11;
const CARD_RADIUS = TILE_RADIUS + PADDING;

const squircle = (width: number, height: number, radius: number) =>
  getSvgPath({ width, height, cornerRadius: radius, cornerSmoothing: 1 });

const TILE_CLIP = `path('${squircle(TILE, TILE, TILE_RADIUS)}')`;

const TONES: Record<Exclude<ToastType, "default">, string> = {
  success: "bg-[#34C759] text-white dark:bg-[#30D158]",
  error: "bg-[#FF3B30] text-white dark:bg-[#FF453A]",
  warning: "bg-[#FF9500] text-white dark:bg-[#FF9F0A]",
  info: "bg-[#007AFF] text-white dark:bg-[#0A84FF]",
  loading: "bg-[#F4F4F9] text-[#868593] dark:bg-[#2C2C2E] dark:text-[#9B9AA7]",
};

const POP = { type: "spring", stiffness: 520, damping: 30 } as const;
const SETTLE = { type: "spring", stiffness: 320, damping: 36 } as const;
const DRAW = { duration: 0.3, delay: 0.1, ease: "easeOut" } as const;
const ARRIVAL = 0.32;
const INSTANT = { duration: 0 } as const;
const LEAVE = { duration: 0.14, ease: "easeIn" } as const;
const BUMP = {
  duration: 0.4,
  delay: LEAVE.duration,
  ease: "easeOut" as const,
  times: [0, 0.4, 1],
};

function Glyph({
  type,
  reduced,
  delay,
}: {
  type: ToastType;
  reduced: boolean;
  delay: number;
}) {
  const stroke = {
    initial: reduced ? false : { pathLength: 0 },
    animate: { pathLength: 1 },
    transition: reduced ? INSTANT : { ...DRAW, delay: DRAW.delay + delay },
  } as const;

  if (type === "loading") {
    return (
      <svg
        viewBox="0 0 24 24"
        className="size-[18px] animate-spin motion-reduce:animate-none"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.75}
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="8" strokeOpacity={0.25} />
        <path d="M12 4a8 8 0 0 1 8 8" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className="size-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {type === "success" && <motion.path d="M6 12.5l4 4 8-9" {...stroke} />}
      {type === "error" && (
        <>
          <motion.path d="M7.5 7.5l9 9" {...stroke} />
          <motion.path d="M16.5 7.5l-9 9" {...stroke} />
        </>
      )}
      {type === "warning" && (
        <>
          <motion.path d="M12 6v7" {...stroke} />
          <circle cx="12" cy="18" r="1.6" fill="currentColor" stroke="none" />
        </>
      )}
      {type === "info" && (
        <>
          <circle cx="12" cy="6.25" r="1.6" fill="currentColor" stroke="none" />
          <motion.path d="M12 11v7" {...stroke} />
        </>
      )}
    </svg>
  );
}

function Tile({
  type,
  fromLoading,
}: {
  type: Exclude<ToastType, "default">;
  fromLoading: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  const delay = fromLoading ? 0 : ARRIVAL;

  return (
    <motion.div
      style={{ clipPath: TILE_CLIP }}
      animate={
        fromLoading && !reduced ? { scale: [1, 1.07, 1] } : { scale: 1 }
      }
      transition={fromLoading && !reduced ? BUMP : INSTANT}
      className={cn(
        "relative flex size-9 shrink-0 items-center justify-center transition-colors duration-200",
        TONES[type],
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={type}
          initial={
            reduced
              ? false
              : {
                  scale: type === "loading" ? 1 : 0.4,
                  opacity: type === "loading" ? 1 : 0,
                }
          }
          animate={{ scale: 1, opacity: 1 }}
          exit={reduced ? undefined : { scale: 0.5, opacity: 0 }}
          transition={
            reduced
              ? INSTANT
              : type === "loading"
              ? { duration: 0.15 }
              : { ...POP, delay: fromLoading ? 0 : ARRIVAL }
          }
          className="flex items-center justify-center"
        >
          <Glyph type={type} reduced={reduced} delay={delay} />
        </motion.span>
      </AnimatePresence>
    </motion.div>
  );
}

function SquircleCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const path = size ? squircle(size.w, size.h, CARD_RADIUS) : undefined;

  return (
    <div
      ref={ref}
      style={{
        clipPath: path ? `path('${path}')` : undefined,
        borderRadius: path ? 0 : CARD_RADIUS,
        padding: PADDING,
      }}
      className={cn(
        "relative flex w-[356px] max-w-[calc(100vw-24px)] items-center gap-3 bg-[var(--color-surface-elevated)]/95 text-[var(--color-text)] border border-white/15 shadow-2xl backdrop-blur-xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

function ToastBody({
  type,
  title,
  description,
  action,
  id,
}: {
  type: ToastType;
  title: ReactNode;
  description?: ReactNode;
  action?: ToastAction;
  id: string | number;
}) {
  const prevType = useRef<ToastType>(type);
  const fromLoading = prevType.current === "loading" && type !== "loading";
  useLayoutEffect(() => {
    prevType.current = type;
  }, [type]);

  return (
    <SquircleCard>
      {type !== "default" && (
        <motion.div
          layout
          transition={SETTLE}
          className="shrink-0"
        >
          <Tile type={type} fromLoading={fromLoading} />
        </motion.div>
      )}
      <div className="min-w-0 flex-1 py-0.5">
        <div className="text-[13px] font-semibold leading-snug text-[var(--color-text)]">
          {title}
        </div>
        {description && (
          <div className="mt-0.5 text-[12px] leading-snug text-[#B6A8C7]">
            {description}
          </div>
        )}
      </div>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.onClick();
            sonner.dismiss(id);
          }}
          className="shrink-0 rounded-lg bg-[var(--color-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
        >
          {action.label}
        </button>
      )}
    </SquircleCard>
  );
}

const emptySubscribe = () => () => {};
function useIsMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function Toaster(props: ComponentProps<typeof Sonner>) {
  const mounted = useIsMounted();
  if (!mounted) return null;

  const content = (
    <Sonner
      position="bottom-right"
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "bg-transparent border-0 shadow-none p-0",
        },
      }}
      {...(props as ToasterProps)}
    />
  );

  return createPortal(content, document.body);
}

function show(type: ToastType, title: ReactNode, options?: ToastOptions) {
  const { description, action, ...rest } = options || {};
  return sonner.custom(
    (id) => (
      <ToastBody
        id={id}
        type={type}
        title={title}
        description={description}
        action={action}
      />
    ),
    rest,
  );
}

export const toast = Object.assign(
  (title: ReactNode, options?: ToastOptions) => show("default", title, options),
  {
    success: (title: ReactNode, options?: ToastOptions) => show("success", title, options),
    error: (title: ReactNode, options?: ToastOptions) => show("error", title, options),
    warning: (title: ReactNode, options?: ToastOptions) => show("warning", title, options),
    info: (title: ReactNode, options?: ToastOptions) => show("info", title, options),
    loading: (title: ReactNode, options?: ToastOptions) => show("loading", title, options),
    dismiss: (id?: string | number) => sonner.dismiss(id),
    promise: <T,>(promise: Promise<T>, messages: ToastPromiseMessages<T>, options?: ToastOptions) => {
      const id = show("loading", messages.loading, { ...options, duration: Infinity });
      promise
        .then((data) => {
          const msg = typeof messages.success === "function" ? messages.success(data) : messages.success;
          sonner.custom(
            (toastId) => <ToastBody id={toastId} type="success" title={msg} />,
            { id, duration: 3500 },
          );
        })
        .catch((err) => {
          const msg = typeof messages.error === "function" ? messages.error(err) : messages.error;
          sonner.custom(
            (toastId) => <ToastBody id={toastId} type="error" title={msg} />,
            { id, duration: 4500 },
          );
        });
      return promise;
    },
  },
);

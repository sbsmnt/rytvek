"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useIsPresent,
  useReducedMotionConfig,
} from "motion/react";
import * as React from "react";
import { duration, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * A card that grows into a dialog. Its picture, title and subtitle travel from the card to
 * their places in the dialog, the card's frame stretches into the panel, and the extra detail
 * fades in once it lands. Closing plays it back into the card.
 *
 *   <MorphingDialog>
 *     <MorphingDialogTrigger className="w-64 border bg-surface" style={{ borderRadius: 12 }}>
 *       <MorphingDialogImage src="/lisbon.jpg" alt="" className="h-40" />
 *       <div className="p-3">
 *         <MorphingDialogTitle>Lisbon</MorphingDialogTitle>
 *         <MorphingDialogSubtitle>Portugal</MorphingDialogSubtitle>
 *       </div>
 *     </MorphingDialogTrigger>
 *     <MorphingDialogContent style={{ borderRadius: 20 }}>
 *       <MorphingDialogImage src="/lisbon.jpg" alt="" className="h-64" />
 *       <div className="p-6">
 *         <MorphingDialogTitle>Lisbon</MorphingDialogTitle>
 *         <MorphingDialogSubtitle>Portugal</MorphingDialogSubtitle>
 *         <MorphingDialogBody>…</MorphingDialogBody>
 *       </div>
 *       <MorphingDialogClose />
 *     </MorphingDialogContent>
 *   </MorphingDialog>
 *
 * Use the same parts in the trigger and the content: each pair is matched up and animated
 * between the two. Set corner radii with `style={{ borderRadius: 12 }}` rather than a class:
 * Motion can only keep corners true while it stretches the frame when the radius is in style,
 * and then the radius morphs from the card's to the dialog's too. It's a real modal dialog underneath (Radix): focus is
 * trapped inside, Escape and a click outside close it, and focus returns to the card. With
 * reduced motion, the dialog simply fades in.
 */

type MorphingDialogContextValue = {
  id: string;
  open: boolean;
  reduced: boolean;
};

const MorphingDialogContext = React.createContext<MorphingDialogContextValue | null>(null);
/** Whether a part is inside the dialog rather than the card, where titles become its label. */
const InContentContext = React.createContext(false);

function useMorphingDialog() {
  const context = React.useContext(MorphingDialogContext);
  if (!context) throw new Error("MorphingDialog parts must be used inside a MorphingDialog.");
  return context;
}

/** The spring that carries the card into the dialog: smooth, with no overshoot. */
const morph = { type: "spring", stiffness: 300, damping: 32, mass: 0.9 } as const;

type MorphingDialogProps = React.ComponentProps<typeof DialogPrimitive.Root>;

function MorphingDialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: MorphingDialogProps) {
  const id = React.useId();
  const reduced = Boolean(useReducedMotionConfig());
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const open = openProp ?? uncontrolledOpen;

  return (
    <MorphingDialogContext.Provider value={{ id, open, reduced }}>
      <LayoutGroup id={id}>
        <DialogPrimitive.Root
          open={open}
          onOpenChange={(next) => {
            if (openProp === undefined) setUncontrolledOpen(next);
            onOpenChange?.(next);
          }}
          {...props}
        >
          {children}
        </DialogPrimitive.Root>
      </LayoutGroup>
    </MorphingDialogContext.Provider>
  );
}

type MorphingDialogTriggerProps = React.ComponentProps<typeof motion.button>;

/** The card. Style it as you like; set its radius with `style={{ borderRadius }}`. */
function MorphingDialogTrigger({
  className,
  style,
  children,
  ...props
}: MorphingDialogTriggerProps) {
  const { id, open, reduced } = useMorphingDialog();
  // Lift the card over its neighbours while it travels, until it settles back.
  const [travelling, setTravelling] = React.useState(false);
  return (
    <DialogPrimitive.Trigger asChild>
      <motion.button
        type="button"
        data-slot="morphing-dialog-trigger"
        data-state={open ? "open" : "closed"}
        layoutId={reduced ? undefined : `${id}-frame`}
        transition={morph}
        onLayoutAnimationStart={() => setTravelling(true)}
        onLayoutAnimationComplete={() => setTravelling(false)}
        whileTap={reduced ? undefined : { scale: 0.98 }}
        style={{ zIndex: travelling || open ? 40 : undefined, ...style }}
        className={cn(
          "relative flex cursor-pointer flex-col overflow-hidden text-left outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          className,
        )}
        {...props}
      >
        {children}
      </motion.button>
    </DialogPrimitive.Trigger>
  );
}

const sizes = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
} as const;

type MorphingDialogContentProps = Omit<
  React.ComponentProps<typeof DialogPrimitive.Content>,
  "asChild"
> & {
  /** Panel width. */
  size?: keyof typeof sizes;
  /** Props for the portal, e.g. a `container` to render into. Rarely needed. */
  portalProps?: React.ComponentProps<typeof DialogPrimitive.Portal>;
};

/** The dialog the card grows into. Set its radius with `style={{ borderRadius }}`. */
function MorphingDialogContent({
  size = "md",
  portalProps,
  className,
  style,
  children,
  ...props
}: MorphingDialogContentProps) {
  const { id, open, reduced } = useMorphingDialog();
  return (
    <AnimatePresence>
      {open && (
        <MorphingDialogPortal
          id={id}
          reduced={reduced}
          size={size}
          portalProps={portalProps}
          className={className}
          style={style}
          {...props}
        >
          {children}
        </MorphingDialogPortal>
      )}
    </AnimatePresence>
  );
}

function MorphingDialogPortal({
  id,
  reduced,
  size = "md",
  portalProps,
  className,
  style,
  children,
  ...props
}: MorphingDialogContentProps & { id: string; reduced: boolean }) {
  // Scrolling waits until the frame has landed: while Motion stretches it, the content is
  // taller than the frame for a moment, which would flash a scrollbar.
  const [settled, setSettled] = React.useState(reduced);
  // Closing shrinks the frame back into the card, so scrolling stops again on the way out.
  const present = useIsPresent();
  React.useEffect(() => {
    // In case no layout animation runs (say the card was scrolled away), settle anyway.
    const id = setTimeout(() => setSettled(true), 1000);
    return () => clearTimeout(id);
  }, []);
  return (
    <DialogPrimitive.Portal forceMount {...portalProps}>
      <DialogPrimitive.Overlay forceMount asChild>
        <motion.div
          data-slot="morphing-dialog-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: duration.slow, ease: ease.smooth } }}
          exit={{ opacity: 0, transition: { duration: duration.base, ease: ease.smooth } }}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] dark:bg-black/60"
        />
      </DialogPrimitive.Overlay>
      {/* A flex wrapper centres the panel, leaving its transform to Motion. */}
      <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
        <DialogPrimitive.Content forceMount asChild {...props}>
          <motion.div
            data-slot="morphing-dialog-content"
            layoutId={reduced ? undefined : `${id}-frame`}
            transition={morph}
            onLayoutAnimationStart={() => setSettled(false)}
            onLayoutAnimationComplete={() => setSettled(true)}
            initial={reduced ? { opacity: 0 } : undefined}
            animate={reduced ? { opacity: 1 } : undefined}
            exit={reduced ? { opacity: 0, transition: { duration: duration.fast } } : undefined}
            style={style}
            className={cn(
              "pointer-events-auto relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden border bg-surface text-surface-foreground shadow-2xl outline-none",
              sizes[size],
              className,
            )}
          >
            <InContentContext.Provider value={true}>
              <div
                data-slot="morphing-dialog-scroll"
                className={cn(
                  "min-h-0 overscroll-contain",
                  settled && present ? "overflow-y-auto" : "overflow-hidden",
                )}
              >
                {children}
              </div>
            </InContentContext.Provider>
          </motion.div>
        </DialogPrimitive.Content>
      </div>
    </DialogPrimitive.Portal>
  );
}

type MorphingDialogImageProps = React.ComponentProps<typeof motion.img>;

/** A picture that travels between the card and the dialog. Size it with className in each. */
function MorphingDialogImage({ className, alt, ...props }: MorphingDialogImageProps) {
  const { id, reduced } = useMorphingDialog();
  return (
    // biome-ignore lint/performance/noImgElement: framework-agnostic; pass an optimised src
    <motion.img
      data-slot="morphing-dialog-image"
      alt={alt}
      layoutId={reduced ? undefined : `${id}-image`}
      transition={morph}
      draggable={false}
      className={cn("block w-full object-cover", className)}
      {...props}
    />
  );
}

type MorphingDialogTextProps = React.ComponentProps<typeof motion.div>;

/** The title. In the dialog it's also the dialog's accessible name. */
function MorphingDialogTitle({ className, ...props }: MorphingDialogTextProps) {
  const { id, reduced } = useMorphingDialog();
  const inContent = React.useContext(InContentContext);
  const text = (
    <motion.div
      data-slot="morphing-dialog-title"
      // "position" keeps the text from stretching while it moves between sizes.
      layoutId={reduced ? undefined : `${id}-title`}
      layout={reduced ? undefined : "position"}
      transition={morph}
      className={cn("font-semibold text-foreground", className)}
      {...props}
    />
  );
  return inContent ? <DialogPrimitive.Title asChild>{text}</DialogPrimitive.Title> : text;
}

/** A line under the title. In the dialog it's also the dialog's description. */
function MorphingDialogSubtitle({ className, ...props }: MorphingDialogTextProps) {
  const { id, reduced } = useMorphingDialog();
  const inContent = React.useContext(InContentContext);
  const text = (
    <motion.div
      data-slot="morphing-dialog-subtitle"
      layoutId={reduced ? undefined : `${id}-subtitle`}
      layout={reduced ? undefined : "position"}
      transition={morph}
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
  return inContent ? (
    <DialogPrimitive.Description asChild>{text}</DialogPrimitive.Description>
  ) : (
    text
  );
}

/** Detail that's only in the dialog. It fades up once the card has nearly landed. */
function MorphingDialogBody({ className, ...props }: MorphingDialogTextProps) {
  const { reduced } = useMorphingDialog();
  return (
    <motion.div
      data-slot="morphing-dialog-body"
      initial={reduced ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0, transition: { ...spring.smooth, delay: reduced ? 0 : 0.12 } }}
      exit={{ opacity: 0, y: 6, transition: { duration: duration.fast, ease: ease.smooth } }}
      className={cn("text-sm", className)}
      {...props}
    />
  );
}

/** An × in the dialog's top-right corner, popping in after the panel opens. */
function MorphingDialogClose({
  className,
  children,
  "aria-label": label = "Close",
  ...props
}: React.ComponentProps<typeof motion.button>) {
  const { reduced } = useMorphingDialog();
  return (
    <DialogPrimitive.Close asChild>
      <motion.button
        type="button"
        data-slot="morphing-dialog-close"
        aria-label={label}
        initial={reduced ? false : { opacity: 0, scale: 0.6 }}
        animate={{
          opacity: 1,
          scale: 1,
          transition: { ...spring.bouncy, delay: reduced ? 0 : 0.15 },
        }}
        exit={{ opacity: 0, scale: 0.6, transition: { duration: duration.instant } }}
        whileTap={reduced ? undefined : { scale: 0.9 }}
        className={cn(
          "absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-full bg-black/35 text-white outline-none backdrop-blur-sm",
          "transition-colors duration-(--duration-fast) hover:bg-black/55 focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
        {...props}
      >
        {children ?? (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            className="size-4"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        )}
      </motion.button>
    </DialogPrimitive.Close>
  );
}

export {
  MorphingDialog,
  MorphingDialogBody,
  MorphingDialogClose,
  MorphingDialogContent,
  type MorphingDialogContentProps,
  MorphingDialogImage,
  type MorphingDialogProps,
  MorphingDialogSubtitle,
  MorphingDialogTitle,
  MorphingDialogTrigger,
  type MorphingDialogTriggerProps,
};

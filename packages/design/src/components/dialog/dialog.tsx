/**
 * Copyright 2026-present Termlnk
 *
 * Licensed under the PolyForm Noncommercial License 1.0.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://polyformproject.org/licenses/noncommercial/1.0.0
 *
 * Use of this software for any commercial purpose is prohibited.
 * The software is provided "AS IS", WITHOUT WARRANTY OR CONDITION OF ANY KIND,
 * either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { Children, createContext, Fragment, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../common/cn';
import { Button } from '../button';
import { ConfigContext } from '../config-provider';
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogPortal, Dialog as DialogProvider, DialogTitle } from './dialog-primitive';

const DIALOG_VIEWPORT_GUTTER = 16;
const DIALOG_VIEWPORT_MAX_WIDTH = `calc(100vw - ${DIALOG_VIEWPORT_GUTTER * 2}px)`;
const DIALOG_VIEWPORT_MAX_HEIGHT = `calc(100vh - ${DIALOG_VIEWPORT_GUTTER * 2}px)`;

interface IDialogDragContextValue {
  draggable: boolean;
  onMouseDown: ((e: ReactMouseEvent<HTMLElement>) => void) | undefined;
}

const DialogDragContext = createContext<IDialogDragContextValue>({
  draggable: false,
  onMouseDown: undefined,
});

export interface IDialogDragHandleProps {
  height?: number | string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Drag region for draggable Dialogs without a visible title bar. Renders nothing when the Dialog is not draggable.
 */
export function DialogDragHandle({ height = 30, className, style }: IDialogDragHandleProps) {
  const { draggable, onMouseDown } = useContext(DialogDragContext);
  if (!draggable || !onMouseDown) {
    return null;
  }

  const resolvedHeight = typeof height === 'number' ? `${height}px` : height;

  return (
    <div
      data-slot="dialog-drag-handle"
      className={cn(
        'tm:pointer-events-auto tm:absolute tm:inset-x-0 tm:top-0 tm:z-0 tm:select-none',
        className
      )}
      style={{
        height: resolvedHeight,
        cursor: 'grab',
        touchAction: 'none',
        ...style,
      }}
      onMouseDown={onMouseDown}
    />
  );
}

function getViewportSize() {
  const { clientWidth, clientHeight } = document.documentElement;
  return { width: clientWidth, height: clientHeight };
}

export interface IDialogProps {
  children: ReactNode;
  style?: CSSProperties;
  open?: boolean;
  width?: number | string;
  title?: ReactNode;

  /** Drag by the title bar or a DialogDragRegion; disables open/close animation. The backdrop follows `mask`. */
  draggable?: boolean;
  defaultPosition?: { x: number; y: number };

  /** @deprecated */
  destroyOnClose?: boolean;
  preservePositionOnDestroy?: boolean;
  footer?: ReactNode;
  mask?: boolean;

  /**
   * Radix modal mode, defaults to `mask`. Set `false` when the dialog embeds non-Radix Portal popups
   * (e.g. base-ui Combobox): modal mode sets `body { pointer-events: none }`, which breaks them.
   */
  modal?: boolean;
  className?: string;
  closable?: boolean;
  maskClosable?: boolean;

  /**
   * whether support press esc to close
   * @default true
   */
  keyboard?: boolean;
  onOpenChange?: (open: boolean) => void;
  onClose?: () => void;
  disableAutoFocus?: boolean;
  showOk?: boolean;
  showCancel?: boolean;
  onOk?: () => void;
  onCancel?: () => void;
}

function useDraggable(
  options: {
    defaultPosition?: { x: number; y: number };
    enabled?: boolean;
    /** Global listeners (window resize) must not stay attached for closed dialogs. */
    open?: boolean;
  } = {}
) {
  const elementRef = useRef<HTMLElement | null>(null);
  const startPosRef = useRef({ x: 0, y: 0 });
  const startClientRef = useRef({ x: 0, y: 0 });
  const initializedRef = useRef(false);
  // Once the user drags the dialog manually, we stop auto-recentering on
  // content resize — their deliberate position wins over content-driven layout.
  const userHasDraggedRef = useRef(false);
  // Lets late-arriving content re-center the dialog.
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const lastKnownSizeRef = useRef<{ width: number; height: number } | null>(null);

  const getElementSize = useCallback((element?: HTMLElement | null) => {
    const targetElement = element ?? elementRef.current;

    if (!targetElement) {
      return lastKnownSizeRef.current;
    }

    const { width, height } = targetElement.getBoundingClientRect();
    if (width > 0 && height > 0) {
      const nextSize = { width, height };
      lastKnownSizeRef.current = nextSize;
      return nextSize;
    }

    return lastKnownSizeRef.current ?? { width, height };
  }, []);

  const clampPositionToViewport = useCallback(
    (nextPosition: { x: number; y: number }, size?: { width: number; height: number }) => {
      const targetSize = size ?? getElementSize();

      if (!targetSize) {
        return nextPosition;
      }

      const { width: viewportWidth, height: viewportHeight } = getViewportSize();
      const minX = DIALOG_VIEWPORT_GUTTER;
      const minY = DIALOG_VIEWPORT_GUTTER;
      const maxX = Math.max(minX, viewportWidth - targetSize.width - DIALOG_VIEWPORT_GUTTER);
      const maxY = Math.max(minY, viewportHeight - targetSize.height - DIALOG_VIEWPORT_GUTTER);

      return {
        x: Math.min(Math.max(nextPosition.x, minX), maxX),
        y: Math.min(Math.max(nextPosition.y, minY), maxY),
      };
    },
    [getElementSize]
  );

  const getCenteredPosition = useCallback((size?: { width: number; height: number } | null) => {
    const targetSize = size ?? getElementSize();
    const { width: viewportWidth, height: viewportHeight } = getViewportSize();

    if (!targetSize) {
      return clampPositionToViewport({
        x: viewportWidth / 2,
        y: viewportHeight / 2,
      }, { width: 0, height: 0 });
    }

    return clampPositionToViewport({
      x: (viewportWidth - targetSize.width) / 2,
      y: (viewportHeight - targetSize.height) / 2,
    }, targetSize);
  }, [clampPositionToViewport, getElementSize]);

  const { defaultPosition = getCenteredPosition(), enabled = false, open = false } = options;

  const [position, setPosition] = useState(defaultPosition);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!elementRef.current || initializedRef.current || options.defaultPosition) {
      return;
    }

    const centeredPosition = getCenteredPosition();
    setPosition(centeredPosition);
    startPosRef.current = centeredPosition;
    initializedRef.current = true;
  }, [getCenteredPosition, options.defaultPosition]);

  const calculateBounds = useCallback((clientX: number, clientY: number) => {
    const newX = startPosRef.current.x + (clientX - startClientRef.current.x);
    const newY = startPosRef.current.y + (clientY - startClientRef.current.y);

    return clampPositionToViewport({ x: newX, y: newY });
  }, [clampPositionToViewport]);

  const startDrag = useCallback((e: ReactMouseEvent<HTMLElement> | MouseEvent) => {
    if (!enabled) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    startPosRef.current = { ...position };
    startClientRef.current = { x: e.clientX, y: e.clientY };
    setIsDragging(true);
    userHasDraggedRef.current = true;

    document.body.style.userSelect = 'none';
  }, [enabled, position]);

  const onDrag = useCallback((e: MouseEvent) => {
    if (!isDragging) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    const newPosition = calculateBounds(e.clientX, e.clientY);
    setPosition(newPosition);
  }, [isDragging, calculateBounds]);

  const endDrag = useCallback(() => {
    setIsDragging(false);
    document.body.style.userSelect = '';
  }, []);

  // Not in setElementRef's null branch: that call cannot tell a real close from ref churn.
  useEffect(() => {
    if (!open) {
      initializedRef.current = false;
      userHasDraggedRef.current = false;
    }
  }, [open]);

  // Teardown restores userSelect too, since endDrag never fires on unmount mid-drag.
  useEffect(() => {
    if (!isDragging) {
      return;
    }

    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', endDrag);

    return () => {
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', endDrag);
      document.body.style.userSelect = '';
    };
  }, [isDragging, onDrag, endDrag]);

  useEffect(() => {
    if (!enabled || !open) {
      return;
    }

    const handleResize = () => {
      const nextSize = getElementSize();

      const nextPosition = options.defaultPosition
        ? clampPositionToViewport(options.defaultPosition, nextSize ?? undefined)
        : getCenteredPosition(nextSize);

      setPosition(nextPosition);
      startPosRef.current = nextPosition;
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [clampPositionToViewport, enabled, open, getElementSize, getCenteredPosition, options.defaultPosition]);

  // Radix's composed ref changes identity each render, so React calls this with (null, node)
  // every render; the null call must stay cheap and idempotent.
  const setElementRef = useCallback((el: HTMLElement | null) => {
    // Observing a detached node would pin the whole dialog DOM tree in memory.
    if (resizeObserverRef.current) {
      resizeObserverRef.current.disconnect();
      resizeObserverRef.current = null;
    }

    elementRef.current = el;

    if (!el) {
      return;
    }

    const nextSize = getElementSize(el);

    if (!initializedRef.current && !options.defaultPosition) {
      const centeredPosition = getCenteredPosition(nextSize);
      setPosition(centeredPosition);
      startPosRef.current = centeredPosition;
      initializedRef.current = true;
    }

    if (!options.defaultPosition && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        if (userHasDraggedRef.current) {
          return;
        }
        // entry.contentRect excludes padding/border; re-measure via border-box.
        const nextSize = getElementSize(el);
        if (!nextSize || nextSize.width <= 0 || nextSize.height <= 0) {
          return;
        }
        const centered = getCenteredPosition(nextSize);
        setPosition(centered);
        startPosRef.current = centered;
      });
      observer.observe(el);
      resizeObserverRef.current = observer;
    }
  }, [getElementSize, getCenteredPosition, options.defaultPosition]);

  return {
    position,
    isDragging,
    elementRef,
    setElementRef,
    handleMouseDown: startDrag,
  };
}

function hasCustomDialogContent(children: ReactNode): boolean {
  return Children.toArray(children).some((child) => {
    if (!isValidElement(child)) {
      return false;
    }

    if (child.type === DialogContent) {
      return true;
    }

    if (child.type === Fragment) {
      const fragmentChildren = (child.props as { children?: ReactNode }).children;
      return hasCustomDialogContent(fragmentChildren);
    }

    return false;
  });
}

export function Dialog(props: IDialogProps) {
  const {
    className,
    children,
    style,
    open = false,
    title,
    width,
    draggable = false,
    defaultPosition,
    footer: propFooter,
    mask = true,
    modal: modalProp,
    keyboard = true,
    closable = true,
    maskClosable = true,
    showOk,
    showCancel,
    disableAutoFocus = false,
    onOpenChange,
    onClose,
    onOk,
    onCancel,
  } = props;

  const { locale } = useContext(ConfigContext);
  const shouldRenderRootOnly = hasCustomDialogContent(children);
  const resolvedWidth = width ? (typeof width === 'number' ? `${width}px` : width) : undefined;
  const modal = modalProp ?? mask;
  const renderStandaloneBackdrop = mask && !modal;

  const { position, isDragging, setElementRef, handleMouseDown } = useDraggable({ defaultPosition, enabled: draggable, open });

  const dragContextValue = useMemo<IDialogDragContextValue>(
    () => ({ draggable, onMouseDown: draggable ? handleMouseDown : undefined }),
    [draggable, handleMouseDown]
  );

  const footer = propFooter ?? (showOk || showCancel
    ? (
      <div className="tm:flex tm:justify-end tm:gap-2">
        {showCancel && (
          <Button variant="outline" onClick={onCancel}>
            {locale?.Confirm?.cancel ?? 'Cancel'}
          </Button>
        )}
        {showOk && (
          <Button variant="default" onClick={onOk}>
            {locale?.Confirm?.confirm ?? 'OK'}
          </Button>
        )}
      </div>
    )
    : null);

  const handleContentRef = useCallback((node: HTMLDivElement | null) => {
    // Forward null too so setElementRef disconnects the ResizeObserver.
    if (draggable) {
      setElementRef(node);
    }
  }, [draggable, setElementRef]);

  const handleOpenChange = useCallback((isOpen: boolean) => {
    if (!mask && !isOpen) {
      return;
    }

    onOpenChange?.(isOpen);

    if (!isOpen) {
      onClose?.();
    }
  }, [onClose, onOpenChange]);

  function handleClickClose() {
    onOpenChange?.(false);
    onClose?.();
  }

  if (shouldRenderRootOnly) {
    return (
      <DialogProvider
        open={open}
        onOpenChange={handleOpenChange}
        modal={modal}
      >
        {renderStandaloneBackdrop && (
          <DialogPortal>
            <div
              data-slot="dialog-backdrop"
              className="tm:fixed tm:inset-0 tm:z-50 tm:bg-darker-black/50"
              onClick={maskClosable ? handleClickClose : undefined}
            />
          </DialogPortal>
        )}
        <DialogDragContext.Provider value={dragContextValue}>
          {children}
        </DialogDragContext.Provider>
      </DialogProvider>
    );
  }

  return (
    <DialogProvider
      open={open}
      onOpenChange={handleOpenChange}
      modal={modal}
    >
      {renderStandaloneBackdrop && (
        <DialogPortal>
          <div
            data-slot="dialog-backdrop"
            className="tm:fixed tm:inset-0 tm:z-50 tm:bg-darker-black/50"
            onClick={maskClosable ? handleClickClose : undefined}
          />
        </DialogPortal>
      )}
      <DialogContent
        ref={handleContentRef}
        className={cn(className, {
          'tm:data-[state=closed]:animate-none tm:data-[state=open]:animate-none': draggable,
        })}
        style={{
          ...style,
          width: resolvedWidth,
          maxWidth: resolvedWidth ? style?.maxWidth ?? DIALOG_VIEWPORT_MAX_WIDTH : style?.maxWidth,
          maxHeight: style?.maxHeight ?? DIALOG_VIEWPORT_MAX_HEIGHT,
          ...(draggable
            ? {
              position: 'fixed',
              margin: 0,
              left: `${position.x}px`,
              top: `${position.y}px`,
              translate: 'none',
              transform: 'none',
              transition: isDragging ? 'none' : undefined,
              cursor: isDragging ? 'grabbing' : undefined,
            }
            : {}),
        }}
        closable={closable}
        onClickClose={handleClickClose}
        onEscapeKeyDown={(e) => {
          if (keyboard) {
            handleClickClose();
          }
          e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (maskClosable) {
            handleClickClose();
          }
          e.preventDefault();
        }}
        onFocusOutside={(e) => {
          // Focus moving into a portalled layer outside this subtree (e.g. IConfirmService
          // dialogs) is not a dismiss intent; outside clicks still close via onPointerDownOutside.
          e.preventDefault();
        }}
        onOpenAutoFocus={(e) => {
          if (disableAutoFocus) {
            e.preventDefault();
          }
        }}
      >
        <DialogDragContext.Provider value={dragContextValue}>
          <DialogHeader
            className={cn({
              'tm:hidden': !title,
            })}
            data-drag-handle={draggable ? 'true' : undefined}
            style={{
              cursor: draggable ? 'grab' : undefined,
              userSelect: draggable ? 'none' : undefined,
              touchAction: draggable ? 'none' : undefined,
            }}
            onMouseDown={draggable ? handleMouseDown : undefined}
          >
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="tm:hidden" />
          </DialogHeader>

          {children}

          {footer && (
            <DialogFooter>
              {footer}
            </DialogFooter>
          )}
        </DialogDragContext.Provider>
      </DialogContent>
    </DialogProvider>
  );
}

import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  open: boolean;
  label: string;
  className: string;
  onClose: () => void;
  initialFocus?: string;
  children: ReactNode;
}

/** Native modal: focus containment/return, inert background, Escape and backdrop. */
export default function Modal({ open, label, className, onClose, initialFocus, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) {
      dialog.showModal();
      if (initialFocus) dialog.querySelector<HTMLElement>(initialFocus)?.focus();
    }
    if (!open && dialog.open) dialog.close();
    return () => { if (dialog.open) dialog.close(); };
  }, [open, initialFocus]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={className}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const items = [...event.currentTarget.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href], [tabindex]")]
          .filter((element) => element.tabIndex >= 0 && !element.hasAttribute("disabled") && element.checkVisibility());
        const first = items[0], last = items.at(-1);
        // Keep keyboard traversal in the modal, including at browser-chrome boundaries.
        if (event.shiftKey && document.activeElement === first && last) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last && first) { event.preventDefault(); first.focus(); }
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

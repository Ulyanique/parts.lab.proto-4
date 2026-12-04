import type { ReactNode } from "react";
import Modal from "./Modal";

interface Props {
  side: "left" | "right";
  compact: boolean;
  open: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

/** Columns on desktop; one modal panel at a time on compact screens (proto-3). */
export default function Drawer({ side, compact, open, title, closeLabel, onClose, children }: Props) {
  if (!compact) return open ? <div className="min-h-0 min-w-0">{children}</div> : null;
  return (
    <Modal initialFocus={side === "left" ? "input" : undefined} open={open} label={title} className={`panel-drawer panel-drawer-${side}`} onClose={onClose}>
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] px-3 py-2">
        <h2 className="mono font-semibold">{title}</h2>
        <button type="button" className="btn" onClick={onClose} aria-label={closeLabel}>×</button>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </Modal>
  );
}

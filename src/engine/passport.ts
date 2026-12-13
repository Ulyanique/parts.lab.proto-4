/** Data-only passport contract shared with parts.lab proto-2/3; not certification. */
export interface StandardRef {
  code: string;
  rel: "осн." | "=" | "≈";
  note?: string;
}

export interface Checked {
  date: string;
  source: string;
  manual?: string;
  ignore?: string[];
}

export interface PartPassport {
  id: string;
  standards: StandardRef[];
  checked?: Checked;
  notes?: string[];
}

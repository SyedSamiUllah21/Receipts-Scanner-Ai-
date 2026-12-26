export type BillItem = {
  description: string;
  qty: number | null;
  unit_price: number | null;
  total: number | null;
};

/** The item table as printed on the bill. Every row has one cell per column. */
export type ItemTable = { columns: string[]; rows: string[][] };

/** What Gemini read from the bill. null means "not printed on the bill". */
export type Extraction = {
  vendor: string | null;
  title: string | null;
  bill_date: string | null;
  invoice_no: string | null;
  currency: string | null;
  subtotal: number | null;
  discount: number | null;
  vat_amount: number | null;
  total: number | null;
  vendor_trn: string | null;
  billed_to: string | null;
  is_tax_invoice: boolean;
  payment_method: string | null;
  vehicle_no: string | null;
  generator_no: string | null;
  job_no: string | null;
  category: string | null;
  description: string | null;
  items: BillItem[];
  /** All text on the bill, line by line. Missing on bills read before this was added. */
  raw_text?: string | null;
  /** Service charge, delivery, tips and fees shown apart from the items. */
  other_charges?: number | null;
  /** Added later, so missing on bills read before that. */
  doc_type?: string | null;
  vendor_phone?: string | null;
  vendor_address?: string | null;
  advance?: number | null;
  balance?: number | null;
  handwriting?: string | null;
  is_handwritten?: boolean;
  item_table?: ItemTable | null;
};

export type ClaimFields = {
  account: string;
  company: string;
  title: string;
  vendor: string;
  bill_date: string;
  invoice_no: string;
  currency: string;
  total: number | null;
  vat_amount: number | null;
  vendor_trn: string;
  vehicle_no: string;
  generator_no: string;
  job_no: string;
  category: string;
  description: string;
  doc_type: string;
  billed_to: string;
  vendor_phone: string;
  vendor_address: string;
  advance: number | null;
  balance: number | null;
  handwriting: string;
  item_table: ItemTable | null;
};

export type Check = { id: string; level: 'ok' | 'warn'; text: string };
export type Status = 'pending' | 'approved' | 'returned' | 'rejected';
export type HistoryEntry = { at: string; action: string; note?: string };

export type Bill = {
  id: string;
  name: string;
  mime: string;
  hash: string;
  blob: Blob;
  extraction: Extraction | null;
  created_at: string;
};

export type Claim = ClaimFields & {
  id: string;
  bill_id: string;
  bill_mime: string;
  bill_hash: string;
  dup_key: string | null;
  status: Status;
  checks: Check[];
  history: HistoryEntry[];
  review_note: string | null;
  created_at: string;
};

export type WorkbookCellStyle = {
  font?: {
    name?: string | null;
    size?: number | null;
    bold?: boolean;
    italic?: boolean;
    underline?: string | null;
    color?: string | null;
  };
  fill?: string | null;
  alignment?: {
    horizontal?: string | null;
    vertical?: string | null;
    wrap_text?: boolean;
    text_rotation?: number;
    shrink_to_fit?: boolean;
    indent?: number;
  };
  border?: Record<string, { style: string; color: string | null }>;
};

export type WorkbookPreviewData = {
  document_name: string;
  sheets: {
    name: string;
    row_count: number;
    column_count: number;
    column_widths?: number[];
    row_heights?: (number | null)[];
    row_numbers?: number[];
    cell_style_ids?: number[][];
    styles?: Record<string, WorkbookCellStyle>;
    merged_cells?: { min_row: number; max_row: number; min_col: number; max_col: number }[];
  }[];
  sheet_index: number;
  offset: number;
  limit: number;
  rows: string[][];
};

import type { ItemTable as Table } from '@/lib/types';

/** The item table of a printed bill, with the bill's own columns. Give onChange to let people correct a cell. */
export function ItemTable({ table, onChange }: { table: Table; onChange?: (table: Table) => void }) {
  const edit = (r: number, c: number, value: string) =>
    onChange?.({ ...table, rows: table.rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? value : cell)) : row)) });
  return (
    <div className="scroll bill-table">
      <table>
        <thead><tr>{table.columns.map((name, c) => <th key={c}>{name}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c} dir="auto">
                  {onChange ? <input aria-label={`${table.columns[c] || 'Column'}, row ${r + 1}`} maxLength={200} value={cell} onChange={(e) => edit(r, c, e.target.value)} /> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

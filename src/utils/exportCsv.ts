/**
 * Utility to convert tabular data to CSV and trigger browser download
 */
export function exportToCsv(filename: string, rows: Record<string, any>[]) {
  if (!rows || !rows.length) return;

  const separator = ',';
  const keys = Object.keys(rows[0]);
  
  const csvContent = [
    keys.map(k => `"${k.replace(/"/g, '""')}"`).join(separator),
    ...rows.map(row =>
      keys
        .map(key => {
          let cell = row[key] === null || row[key] === undefined ? '' : row[key];
          cell = cell instanceof Date ? cell.toLocaleString() : cell.toString();
          return `"${cell.replace(/"/g, '""')}"`;
        })
        .join(separator)
    ),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function pageNumbers(specification: string | undefined, count: number, limit: number) {
  if (count > 300) throw new Error('This PDF exceeds the 300-page document limit.');
  if (!specification?.trim()) {
    if (count > limit) throw new Error(`Select at most ${limit} pages for this operation.`);
    return Array.from({ length: count }, (_, i) => i + 1);
  }
  const pages: number[] = [];
  for (const part of specification.split(',')) {
    const match = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*$/.exec(part);
    if (!match) throw new Error('Enter page numbers or ranges, for example 1, 3–5 using a hyphen.');
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end < start || end > count) throw new Error(`Choose pages between 1 and ${count}.`);
    if (pages.length + end - start + 1 > limit) throw new Error(`Select at most ${limit} pages for this operation.`);
    for (let page = start; page <= end; page++) pages.push(page);
  }
  return pages;
}

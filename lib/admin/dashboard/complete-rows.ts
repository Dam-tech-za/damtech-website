// Supabase may cap responses below the requested size. Advance by the actual
// number returned and reject partial or shifting results before computing sums.
export async function completeRows<T extends { id: string }>(
  read: (from: number, to: number) => PromiseLike<{
    data: T[] | null; count: number | null; error: unknown;
  }>,
) {
  const rows: T[] = [];
  const ids = new Set<string>();
  let expected: number | undefined;
  do {
    const { data, count, error } = await read(rows.length, rows.length + 499);
    if (error || !data || count === null || (expected !== undefined && count !== expected)) {
      throw new Error("Dashboard query incomplete");
    }
    expected = count;
    if ((!data.length && rows.length < count) || rows.length + data.length > count) {
      throw new Error("Dashboard row count mismatch");
    }
    for (const row of data) {
      if (!row.id || ids.has(row.id)) throw new Error("Dashboard row set changed");
      ids.add(row.id);
      rows.push(row);
    }
  } while (rows.length < expected);
  return { data: rows };
}

const TOO_BIG = /response size exceeded|exceeded the size limit/i;

/** Searches a block range. When it holds too many events for one answer, splits it in half and searches each half. */
export const searchBlocks = async <T>(
  search: (from: bigint, to: bigint) => Promise<T[]>,
  from: bigint,
  to: bigint,
): Promise<T[]> => {
  try {
    return await search(from, to);
  } catch (e) {
    if (from >= to || !TOO_BIG.test(String(e))) throw e;
    const middle = (from + to) / 2n;
    const halves = await Promise.all([searchBlocks(search, from, middle), searchBlocks(search, middle + 1n, to)]);
    return halves.flat();
  }
};

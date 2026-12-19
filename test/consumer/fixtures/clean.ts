// Clean under every layer: its one anti-slop disable has a reason and an allow class in the consumer config.
// oxlint-disable-next-line anti-slop/no-array-filter-map -- two short passes read more clearly than one reduce
export const doubledOdds = [1, 2, 3, 4].filter((value) => value % 2 === 1).map((value) => value * 2);

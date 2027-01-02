/** A number with its word: "1 lesson", "3 lessons". */
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;

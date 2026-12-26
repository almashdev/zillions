import "server-only";
import { savedSorts, type ListSort, type SavedSorts } from "@almash/kit/list";
import { call } from "./db";

/** The sort this person chose for each list (0163); none when the database does not answer: a list then opens in its own order. */
export const sortsOf = async (staffId: string): Promise<SavedSorts> => savedSorts(await call("list_sorts", staffId).catch(() => null));
export const saveSort = (staffId: string, list: string, sort: ListSort): Promise<unknown> => call("list_sort_save", staffId, list, sort);

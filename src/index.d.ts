export interface TokenizeOptions {
  /** "fold" (default) lets Köln and Koln, ёлка and елка, vowelled and plain Arabic meet; "keep" does not. */
  accents?: 'fold' | 'keep';
  /** Also emit single Chinese, Japanese and Korean characters, so that one-character queries work. Default true. */
  singles?: boolean;
  /** Also emit the first four letters of longer words, which lets inflected forms meet. Default false. */
  prefixes?: boolean;
  /** Also emit the parts of camelCase and snake_case names. Default false. */
  identifiers?: boolean;
}

export interface Token {
  token: string;
  /** UTF-16 offsets: text.slice(start, end) is what the token was made from. */
  start: number;
  end: number;
}

/**
 * Search tokens of a text in any language, in text order. Use the same options for documents and queries.
 * A second argument that is not an object is ignored, so the function can be given to minisearch or Array.map as it is.
 */
export function tokenize(text: string, options?: TokenizeOptions | string | number): string[];

/** Like tokenize, with the place of each token. */
export function tokenizeWithOffsets(text: string, options?: TokenizeOptions): Token[];

/** Where the words of the query are in the text: sorted, non-overlapping [start, end] pairs for highlighting. */
export function matchRanges(text: string, query: string, options?: Omit<TokenizeOptions, 'singles'>): [number, number][];

export type FtsOptions = Omit<TokenizeOptions, 'singles'>;

/** Value for tokenize= in CREATE VIRTUAL TABLE ... USING fts5. */
export const FTS5_TOKENIZER: 'ascii';

/** Text to store in an FTS5 column. */
export function ftsText(text: string, options?: FtsOptions): string;

/**
 * Expression for MATCH that is always valid, whatever the user typed; `""` (finds nothing) when there is no word in it.
 * match "any" (default) ranks texts with some of the words, "all" wants every word and exact phrases in Chinese,
 * Japanese, Korean and Thai.
 */
export function ftsQuery(query: string, options?: FtsOptions & { match?: 'any' | 'all' }): string;

/** The Unicode version that decides which characters are letters, on every runtime. */
export const UNICODE_VERSION: string;

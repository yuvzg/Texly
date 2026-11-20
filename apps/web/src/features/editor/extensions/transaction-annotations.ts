/**
 * Transaction annotations for CodeMirror 6 in Texly.
 * Enables distinguishing user-originated edits from programmatic updates,
 * server sync replacements, draft restorations, and future AI review transactions.
 */

import { Annotation, type Transaction } from '@codemirror/state';

export type TransactionOrigin =
  | 'user'
  | 'programmatic'
  | 'ai-review'
  | 'server-sync'
  | 'draft-restore';

/**
 * CodeMirror Annotation identifying the origin of an editor transaction.
 */
export const transactionOriginAnnotation = Annotation.define<TransactionOrigin>();

/**
 * Extracts the transaction origin from a CodeMirror transaction or update.
 * Defaults to 'user' if the transaction modified the document without an explicit annotation.
 */
export function getTransactionOrigin(transactions: readonly Transaction[]): TransactionOrigin {
  for (const tr of transactions) {
    const origin = tr.annotation(transactionOriginAnnotation);
    if (origin) {
      return origin;
    }
  }
  return 'user';
}


import mongoose from 'mongoose';

let transactionSupport: boolean | null = null;

/**
 * Checks if the connected MongoDB instance supports transactions (requires replica set).
 */
export async function checkTransactionSupport(): Promise<boolean> {
  if (transactionSupport !== null) {
    return transactionSupport;
  }
  try {
    // Run a quick check command to see if we are in a replica set
    const status = await mongoose.connection.db?.admin().command({ replSetGetStatus: 1 }).catch(() => null);
    transactionSupport = !!status;
  } catch (e) {
    // Fallback check: if it fails, assume no transactions (common on standalone local development)
    transactionSupport = false;
  }
  return transactionSupport;
}

/**
 * Helper to run multiple database operations inside a transaction.
 * If the connected MongoDB is a standalone instance (no replica set),
 * it falls back to running the operations sequentially without a transaction.
 */
export async function runInTransaction<T>(
  fn: (session: mongoose.ClientSession | undefined) => Promise<T>
): Promise<T> {
  const supportsTx = await checkTransactionSupport();

  if (!supportsTx) {
    // Fallback: Run without transactions
    return fn(undefined);
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const result = await fn(session);
    await session.commitTransaction();
    return result;
  } catch (error: any) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    // Double check if it failed due to transaction support mid-execution
    if (error.message && (
      error.message.includes('replica set') || 
      error.message.includes('Transaction numbers')
    )) {
      transactionSupport = false;
      console.warn('MongoDB replica set check failed during execution. Retrying without transaction session.');
      return fn(undefined);
    }
    throw error;
  } finally {
    session.endSession();
  }
}

package teashim;

/**
 * Stand-in for java.util.concurrent.locks.StampedLock under TeaVM, where scripts run on one thread.
 * Every stamp is valid and nothing ever blocks.
 */
public final class StampedLock {
    private int readers;
    private boolean writer;

    public long readLock() { readers++; return 1L; }
    public long writeLock() { writer = true; return 2L; }
    public long tryOptimisticRead() { return 3L; }
    public boolean validate(long stamp) { return true; }
    public void unlockRead(long stamp) { if (readers > 0) readers--; }
    public void unlockWrite(long stamp) { writer = false; }
    public void unlock(long stamp) { if (stamp == 2L) writer = false; else if (readers > 0) readers--; }
    public boolean isReadLocked() { return readers > 0; }
    public boolean isWriteLocked() { return writer; }
}

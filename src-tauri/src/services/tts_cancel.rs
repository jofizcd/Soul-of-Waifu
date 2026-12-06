
use std::sync::atomic::{AtomicU64, Ordering};

static CURRENT: AtomicU64 = AtomicU64::new(0);
static CANCELLED_UP_TO: AtomicU64 = AtomicU64::new(0);

thread_local! {
    static THREAD_TOKEN: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

pub fn begin() -> u64 {
    CURRENT.fetch_add(1, Ordering::SeqCst) + 1
}

pub fn cancel() {
    let current = CURRENT.load(Ordering::SeqCst);
    CANCELLED_UP_TO.store(current, Ordering::SeqCst);
}

pub fn is_cancelled(token: u64) -> bool {
    CANCELLED_UP_TO.load(Ordering::SeqCst) >= token
}

pub fn set_thread_token(token: u64) {
    THREAD_TOKEN.with(|slot| slot.set(token));
}

pub fn is_thread_cancelled() -> bool {
    let token = THREAD_TOKEN.with(|slot| slot.get());
    token > 0 && is_cancelled(token)
}

pub fn is_current_cancelled() -> bool {
    let current = CURRENT.load(Ordering::SeqCst);
    current > 0 && CANCELLED_UP_TO.load(Ordering::SeqCst) >= current
}

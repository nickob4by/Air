fn sieve(n: usize) -> usize {
    if n < 2 { return 0; }
    let mut buf = vec![0u8; n + 1];
    let mut count = 0usize;
    let mut p = 2usize;
    while p <= n {
        if buf[p] == 0 {
            count += 1;
            let mut m = p * p;
            while m <= n {
                buf[m] = 1;
                m += p;
            }
        }
        p += 1;
    }
    count
}

fn main() {
    let n: usize = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(0);
    println!("{}", sieve(n));
}

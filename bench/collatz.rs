fn collatz(n: i64) -> i64 {
    let mut total: i64 = 0;
    for k in 1..=n {
        let mut cur = k;
        while cur > 1 {
            if cur % 2 == 0 {
                cur /= 2;
            } else {
                cur = cur * 3 + 1;
            }
            total += 1;
        }
    }
    total
}

fn main() {
    let n: i64 = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(0);
    println!("{}", collatz(n));
}

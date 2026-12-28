fn sum_mod(n: i64) -> i64 {
    let mut acc: i64 = 0;
    for i in 0..n {
        acc += i % 97;
    }
    acc
}

fn main() {
    let n: i64 = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(0);
    println!("{}", sum_mod(n));
}

function sieve(n) {
  if (n < 2) return 0;
  const buf = new Uint8Array(n + 1);
  let count = 0;
  for (let p = 2; p <= n; p++) {
    if (buf[p] === 0) {
      count++;
      for (let m = p * p; m <= n; m += p) buf[m] = 1;
    }
  }
  return count;
}
console.log(sieve(parseInt(process.argv[2] || "0", 10)));

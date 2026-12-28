function collatz(n) {
  let total = 0;
  for (let k = 1; k <= n; k++) {
    let cur = k;
    while (cur > 1) {
      if (cur % 2 === 0) cur = cur / 2;
      else cur = cur * 3 + 1;
      total++;
    }
  }
  return total;
}
const n = parseInt(process.argv[2] || "0", 10);
console.log(collatz(n));

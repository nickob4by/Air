function sumMod(n) {
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += i % 97;
  }
  return acc;
}
const n = parseInt(process.argv[2] || "0", 10);
console.log(sumMod(n));

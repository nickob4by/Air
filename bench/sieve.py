import sys

def sieve(n):
    if n < 2:
        return 0
    buf = bytearray(n + 1)
    count = 0
    for p in range(2, n + 1):
        if buf[p] == 0:
            count += 1
            for m in range(p * p, n + 1, p):
                buf[m] = 1
    return count

print(sieve(int(sys.argv[1]) if len(sys.argv) > 1 else 0))

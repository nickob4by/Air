import sys

def collatz(n):
    total = 0
    for k in range(1, n + 1):
        cur = k
        while cur > 1:
            if cur % 2 == 0:
                cur //= 2
            else:
                cur = cur * 3 + 1
            total += 1
    return total

n = int(sys.argv[1]) if len(sys.argv) > 1 else 0
print(collatz(n))

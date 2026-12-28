import sys

def sum_mod(n):
    acc = 0
    for i in range(n):
        acc += i % 97
    return acc

n = int(sys.argv[1]) if len(sys.argv) > 1 else 0
print(sum_mod(n))

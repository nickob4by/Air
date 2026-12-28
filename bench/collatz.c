#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

static int64_t collatz(int64_t n) {
    int64_t total = 0;
    for (int64_t k = 1; k <= n; k++) {
        int64_t cur = k;
        while (cur > 1) {
            if (cur % 2 == 0) {
                cur = cur / 2;
            } else {
                cur = cur * 3 + 1;
            }
            total++;
        }
    }
    return total;
}

int main(int argc, char **argv) {
    int64_t n = argc > 1 ? strtoll(argv[1], NULL, 10) : 0;
    printf("%lld\n", (long long)collatz(n));
    return 0;
}

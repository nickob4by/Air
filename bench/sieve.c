#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

static int64_t sieve(int64_t n) {
    if (n < 2) return 0;
    uint8_t *buf = (uint8_t *)calloc((size_t)(n + 1), 1);
    int64_t count = 0;
    for (int64_t p = 2; p <= n; p++) {
        if (buf[p] == 0) {
            count++;
            for (int64_t m = p * p; m <= n; m += p) {
                buf[m] = 1;
            }
        }
    }
    free(buf);
    return count;
}

int main(int argc, char **argv) {
    int64_t n = argc > 1 ? strtoll(argv[1], NULL, 10) : 0;
    printf("%lld\n", (long long)sieve(n));
    return 0;
}

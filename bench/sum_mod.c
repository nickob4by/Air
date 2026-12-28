#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>

static int64_t sum_mod(int64_t n) {
    int64_t acc = 0;
    for (int64_t i = 0; i < n; i++) {
        acc += i % 97;
    }
    return acc;
}

int main(int argc, char **argv) {
    int64_t n = argc > 1 ? strtoll(argv[1], NULL, 10) : 0;
    printf("%lld\n", (long long)sum_mod(n));
    return 0;
}

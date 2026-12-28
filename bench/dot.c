#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

static double dot(const double * restrict a, const double * restrict b, int64_t n) {
    double s = 0.0;
    for (int64_t i = 0; i < n; i++) {
        s += a[i] * b[i];
    }
    return s;
}

int main(int argc, char **argv) {
    int64_t n = (argc > 1) ? strtoll(argv[1], NULL, 10) : 16000000;
    double *a = (double *)malloc((size_t)n * sizeof(double));
    double *b = (double *)malloc((size_t)n * sizeof(double));
    for (int64_t i = 0; i < n; i++) {
        a[i] = (double)(i % 97) * 0.01;
        b[i] = (double)((i + 13) % 89) * 0.01;
    }
    double r = dot(a, b, n);
    printf("%.6f\n", r);
    free(a);
    free(b);
    return 0;
}

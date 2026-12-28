#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>

static const uint64_t P1 = 0x9E3779B185EBCA87ULL;
static const uint64_t P2 = 0xC2B2AE3D27D4EB4FULL;
static const uint64_t P3 = 0x165667B19E3779F9ULL;
static const uint64_t P4 = 0x85EBCA77C2B2AE63ULL;
static const uint64_t P5 = 0x27D4EB2F165667C5ULL;

static inline uint64_t rotl64(uint64_t x, int r) { return (x << r) | (x >> (64 - r)); }
static inline uint64_t rd64(const uint8_t *p) { uint64_t v; memcpy(&v, p, 8); return v; }
static inline uint32_t rd32(const uint8_t *p) { uint32_t v; memcpy(&v, p, 4); return v; }
static inline uint64_t xxh_round(uint64_t acc, uint64_t inp) {
    acc += inp * P2; acc = rotl64(acc, 31); return acc * P1;
}
static inline uint64_t merge_round(uint64_t acc, uint64_t val) {
    val = xxh_round(0, val); acc ^= val; return acc * P1 + P4;
}

static uint64_t xxh64(const uint8_t *p, size_t len, uint64_t seed) {
    uint64_t h;
    size_t i = 0;
    if (len >= 32) {
        uint64_t v1 = seed + P1 + P2, v2 = seed + P2, v3 = seed, v4 = seed - P1;
        while (i + 32 <= len) {
            v1 = xxh_round(v1, rd64(p + i));
            v2 = xxh_round(v2, rd64(p + i + 8));
            v3 = xxh_round(v3, rd64(p + i + 16));
            v4 = xxh_round(v4, rd64(p + i + 24));
            i += 32;
        }
        h = rotl64(v1, 1) + rotl64(v2, 7) + rotl64(v3, 12) + rotl64(v4, 18);
        h = merge_round(h, v1); h = merge_round(h, v2); h = merge_round(h, v3); h = merge_round(h, v4);
    } else {
        h = seed + P5;
    }
    h += (uint64_t)len;
    while (i + 8 <= len) {
        uint64_t k1 = xxh_round(0, rd64(p + i));
        h ^= k1; h = rotl64(h, 27) * P1 + P4; i += 8;
    }
    if (i + 4 <= len) {
        h ^= (uint64_t)rd32(p + i) * P1;
        h = rotl64(h, 23) * P2 + P3; i += 4;
    }
    while (i < len) {
        h ^= (uint64_t)p[i] * P5;
        h = rotl64(h, 11) * P1; i++;
    }
    h ^= h >> 33; h *= P2;
    h ^= h >> 29; h *= P3;
    h ^= h >> 32;
    return h;
}

int main(int argc, char **argv) {
    if (argc > 1) {
        size_t mb = (size_t)strtoull(argv[1], NULL, 10);
        size_t n = mb * 1048576ULL;
        uint8_t *buf = (uint8_t *)malloc(n);
        for (size_t i = 0; i < n; i++) buf[i] = (uint8_t)(i & 255);
        printf("%016llx\n", (unsigned long long)xxh64(buf, n, 0));
        free(buf);
        return 0;
    }
    return 0;
}

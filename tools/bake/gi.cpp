// Bounced light for the whole Mount, baked offline into a coarse 3D grid.
//   g++ -O3 -march=native -std=c++17 -pthread gi.cpp -o gi && ./gi soup.bin out.raw [rays] [threads]
//
// At every grid point it gathers the light arriving from all sides through a small path tracer and keeps it as linear
// spherical harmonics (a + b·n = the irradiance on a surface facing n):
//   term 0      the open sky seen from here (a uniform sky giving an unshaded floor the irradiance 1)
//   term 1      that sky's light after bouncing off the buildings and the ground (1–3 bounces)
//   term 2 …    sunlight after bouncing, for each of DIRS sun directions (per unit of beam illuminance)
// The runtime mixes the terms for the hour (src/env/gi.js). Points inside masonry copy their open neighbours.
// Output: int32 header { version, nx, ny, nz, terms, nDirs }, float { x0, y0, z0, cell }, nDirs × 3 floats, then
// terms × cells × { a, bx, by, bz, }, float32 and, last, one float per cell: the share of its value that is its own (0/1).
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstdint>
#include <vector>
#include <thread>
#include <atomic>
#include <algorithm>
#include <chrono>
using std::vector;
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline V norm(V a) { float l = std::sqrt(dot(a, a)); return a * (1.f / (l > 1e-20f ? l : 1e-20f)); }

struct Tri { V a, e1, e2; V n; float alb; };
struct Node { float lo[3]; int32_t left; float hi[3]; int32_t count; };   // count > 0: leaf, left = first triangle
static vector<Tri> T;
static vector<Node> B;

static void build() {
  int n = (int)T.size();
  vector<int> id(n);
  vector<V> c(n), lo(n), hi(n);
  for (int i = 0; i < n; i++) {
    V a = T[i].a, b = a + T[i].e1, d = a + T[i].e2;
    lo[i] = {std::min({a.x, b.x, d.x}), std::min({a.y, b.y, d.y}), std::min({a.z, b.z, d.z})};
    hi[i] = {std::max({a.x, b.x, d.x}), std::max({a.y, b.y, d.y}), std::max({a.z, b.z, d.z})};
    c[i] = (lo[i] + hi[i]) * 0.5f; id[i] = i;
  }
  auto ax = [](const V& v, int k) { return k == 0 ? v.x : k == 1 ? v.y : v.z; };
  struct Job { int node, a, b; };
  B.reserve(n * 2); B.push_back({});
  vector<Job> st{{0, 0, n}};
  while (!st.empty()) {
    Job j = st.back(); st.pop_back();
    float bl[3] = {1e30f, 1e30f, 1e30f}, bh[3] = {-1e30f, -1e30f, -1e30f}, cl[3] = {1e30f, 1e30f, 1e30f}, ch[3] = {-1e30f, -1e30f, -1e30f};
    for (int i = j.a; i < j.b; i++) for (int k = 0; k < 3; k++) {
      bl[k] = std::min(bl[k], ax(lo[id[i]], k)); bh[k] = std::max(bh[k], ax(hi[id[i]], k));
      cl[k] = std::min(cl[k], ax(c[id[i]], k)); ch[k] = std::max(ch[k], ax(c[id[i]], k));
    }
    Node& N = B[j.node];
    for (int k = 0; k < 3; k++) { N.lo[k] = bl[k]; N.hi[k] = bh[k]; }
    int m = j.b - j.a, bestK = -1, bestS = 0; float best = 1e30f;
    const int BN = 16;
    if (m > 4) for (int k = 0; k < 3; k++) {
      float w = ch[k] - cl[k]; if (w < 1e-6f) continue;
      int cnt[BN] = {0}; float L[BN][3], H[BN][3];
      for (int q = 0; q < BN; q++) for (int r = 0; r < 3; r++) { L[q][r] = 1e30f; H[q][r] = -1e30f; }
      for (int i = j.a; i < j.b; i++) {
        int q = std::min(BN - 1, (int)((ax(c[id[i]], k) - cl[k]) / w * BN)); cnt[q]++;
        for (int r = 0; r < 3; r++) { L[q][r] = std::min(L[q][r], ax(lo[id[i]], r)); H[q][r] = std::max(H[q][r], ax(hi[id[i]], r)); }
      }
      auto area = [](float* l, float* h) { float a = h[0] - l[0], b = h[1] - l[1], c = h[2] - l[2]; return a < 0 ? 0.f : a * b + b * c + c * a; };
      float rightA[BN]; int rightC[BN]; float l[3] = {1e30f, 1e30f, 1e30f}, h[3] = {-1e30f, -1e30f, -1e30f}; int cc = 0;
      for (int q = BN - 1; q > 0; q--) { for (int r = 0; r < 3; r++) { l[r] = std::min(l[r], L[q][r]); h[r] = std::max(h[r], H[q][r]); } cc += cnt[q]; rightA[q] = area(l, h); rightC[q] = cc; }
      for (int r = 0; r < 3; r++) { l[r] = 1e30f; h[r] = -1e30f; } cc = 0;
      for (int q = 0; q < BN - 1; q++) {
        for (int r = 0; r < 3; r++) { l[r] = std::min(l[r], L[q][r]); h[r] = std::max(h[r], H[q][r]); } cc += cnt[q];
        float s = area(l, h) * cc + rightA[q + 1] * rightC[q + 1];
        if (cc && rightC[q + 1] && s < best) { best = s; bestK = k; bestS = q; }
      }
    }
    if (bestK < 0) { N.left = j.a; N.count = m; continue; }
    float w = ch[bestK] - cl[bestK];
    int mid = (int)(std::partition(id.begin() + j.a, id.begin() + j.b, [&](int i) { return std::min(BN - 1, (int)((ax(c[i], bestK) - cl[bestK]) / w * BN)) <= bestS; }) - id.begin());
    int l = (int)B.size(); N.left = l; N.count = 0;
    B.push_back({}); B.push_back({});
    st.push_back({l, j.a, mid}); st.push_back({l + 1, mid, j.b});
  }
  vector<Tri> t2(n); for (int i = 0; i < n; i++) t2[i] = T[id[i]]; T.swap(t2);
}

struct Hit { float t; int tri; };
static bool trace(V o, V d, float tmax, Hit& h, bool any) {
  float inv[3] = {1.f / (std::fabs(d.x) > 1e-9f ? d.x : 1e-9f), 1.f / (std::fabs(d.y) > 1e-9f ? d.y : 1e-9f), 1.f / (std::fabs(d.z) > 1e-9f ? d.z : 1e-9f)}, O[3] = {o.x, o.y, o.z};
  h.t = tmax; h.tri = -1;
  int st[64], sp = 0; st[sp++] = 0;
  auto box = [&](const Node& n) {
    float t0 = 0, t1 = h.t;
    for (int k = 0; k < 3; k++) { float a = (n.lo[k] - O[k]) * inv[k], b = (n.hi[k] - O[k]) * inv[k]; t0 = std::max(t0, std::min(a, b)); t1 = std::min(t1, std::max(a, b)); }
    return t0 <= t1 ? t0 : 1e30f;
  };
  if (box(B[0]) > 1e29f) return false;
  while (sp) {
    const Node& n = B[st[--sp]];
    if (n.count) {
      for (int i = n.left; i < n.left + n.count; i++) {
        const Tri& t = T[i];
        V p = cross(d, t.e2); float det = dot(t.e1, p); if (std::fabs(det) < 1e-12f) continue;
        float f = 1.f / det; V s = o - t.a; float u = dot(s, p) * f; if (u < 0 || u > 1) continue;
        V q = cross(s, t.e1); float v = dot(d, q) * f; if (v < 0 || u + v > 1) continue;
        float tt = dot(t.e2, q) * f;
        if (tt > 1e-4f && tt < h.t) { h.t = tt; h.tri = i; if (any) return true; }
      }
    } else {
      float a = box(B[n.left]), b = box(B[n.left + 1]);
      int l = n.left, r = n.left + 1; if (a > b) { std::swap(a, b); std::swap(l, r); }
      if (b < 1e29f) st[sp++] = r;
      if (a < 1e29f) st[sp++] = l;
    }
  }
  return h.tri >= 0;
}
struct Rng { uint64_t s; float f() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return (float)((s >> 40) * (1.0 / 16777216.0)); } };
static V cosine(V n, Rng& r) {
  float a = 6.2831853f * r.f(), z = 2 * r.f() - 1, q = std::sqrt(std::max(0.f, 1 - z * z));
  return norm(n + V{q * std::cos(a), q * std::sin(a), z} * 0.999f);
}

int main(int argc, char** argv) {
  const int RAYS = argc > 3 ? atoi(argv[3]) : 256, TH = argc > 4 ? atoi(argv[4]) : 4;
  // the Mount with its walls and stoas (the box of env/visibility.js), world metres
  const float X0 = -15, Y0 = -16, Z0 = -255, CELL = argc > 5 ? atof(argv[5]) : 3.f;
  const int NX = (int)(270 / CELL), NY = (int)(81 / CELL), NZ = (int)(270 / CELL);
  FILE* f = fopen(argv[1], "rb"); uint32_t n; if (!f || fread(&n, 4, 1, f) != 1) return 1;
  vector<float> raw((size_t)n * 12); if (fread(raw.data(), 4, raw.size(), f) != raw.size()) return 1; fclose(f);
  double meanA = 0;
  for (uint32_t i = 0; i < n; i++) {
    float* p = &raw[(size_t)i * 12]; Tri t; t.a = {p[0], p[1], p[2]};
    t.e1 = V{p[3], p[4], p[5]} - t.a; t.e2 = V{p[6], p[7], p[8]} - t.a;
    V c = cross(t.e1, t.e2); if (dot(c, c) < 1e-14f) continue; t.n = norm(c);
    t.alb = std::min(0.8f, 0.2126f * p[9] + 0.7152f * p[10] + 0.0722f * p[11]); meanA += t.alb; T.push_back(t);
  }
  build();
  // sun (and moon) directions over Jerusalem: rings of altitude, azimuth from north through east
  vector<V> D; auto add = [&](float alt, float az) { float a = alt * 0.0174533f, z = az * 0.0174533f; D.push_back({std::cos(a) * std::sin(z), std::sin(a), -std::cos(a) * std::cos(z)}); };
  for (float az : {65.f, 95.f, 125.f, 155.f, 205.f, 235.f, 265.f, 295.f}) add(7, az);
  for (float az : {75.f, 110.f, 145.f, 180.f, 215.f, 250.f, 285.f}) add(27, az);
  for (float az : {90.f, 135.f, 180.f, 225.f, 270.f}) add(52, az);
  add(78, 180);
  const int K = (int)D.size(), TERMS = K + 2;
  fprintf(stderr, "%zu triangles, mean albedo %.2f, %d nodes, grid %d x %d x %d, %d directions\n", T.size(), meanA / T.size(), (int)B.size(), NX, NY, NZ, K);
  const size_t C = (size_t)NX * NY * NZ;
  vector<float> out(C * TERMS * 4, 0.f), own(C, 0.f);
  std::atomic<int> next{0}; auto t0 = std::chrono::steady_clock::now();
  auto work = [&]() {
    vector<float> acc(TERMS * 4), lit(TERMS);
    for (;;) {
      int j = next++; if (j >= NZ * NY) return;
      int iz = j / NY, iy = j % NY;
      if (iy == 0 && iz % 10 == 0) fprintf(stderr, "%d/%d  %.0f s\n", iz, NZ, std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count());
      for (int ix = 0; ix < NX; ix++) {
        const size_t c = ((size_t)iz * NY + iy) * NX + ix;
        V P{X0 + (ix + .5f) * CELL, Y0 + (iy + .5f) * CELL, Z0 + (iz + .5f) * CELL};
        Rng r{(uint64_t)(c + 1) * 0x9E3779B97F4A7C15ull | 1};
        // a point inside masonry sees back faces close by: it holds no light of its own
        int back = 0, seen = 0;
        for (int k = 0; k < 24; k++) { float y = 1 - 2 * (k + .5f) / 24, q = std::sqrt(1 - y * y), a = k * 2.399963f; V d{q * std::cos(a), y, q * std::sin(a)}; Hit h; if (trace(P, d, 40, h, false)) { seen++; if (dot(T[h.tri].n, d) > 0) back++; } }
        if (back > 6) continue;
        std::fill(acc.begin(), acc.end(), 0.f);
        const float phi = r.f() * 6.2831853f, shift = r.f();
        for (int k = 0; k < RAYS; k++) {
          float y = 1 - 2 * std::fmod((k + shift) / RAYS, 1.f), q = std::sqrt(std::max(0.f, 1 - y * y)), a = phi + k * 2.3999632f;
          V w{q * std::cos(a), y, q * std::sin(a)};
          std::fill(lit.begin(), lit.end(), 0.f);
          V o = P, d = w; float thr = 1;
          for (int bounce = 0; bounce < 4; bounce++) {
            Hit h;
            if (!trace(o, d, 3000, h, false)) {
              if (d.y > 0) lit[bounce ? 1 : 0] += thr * 0.3183099f;
              else { const float g = 0.28f * 0.3183099f * thr; lit[1] += g; for (int s = 0; s < K; s++) lit[2 + s] += g * D[s].y; } // the open country
              break;
            }
            if (bounce == 3) break;
            const Tri& t = T[h.tri]; V nn = dot(t.n, d) > 0 ? t.n * -1.f : t.n;
            V x = o + d * h.t + nn * 0.004f; thr *= t.alb;
            for (int s = 0; s < K; s++) { float cs = dot(nn, D[s]); Hit g; if (cs > 0 && !trace(x, D[s], 3000, g, true)) lit[2 + s] += thr * 0.3183099f * cs; }
            o = x; d = cosine(nn, r);
          }
          for (int s = 0; s < TERMS; s++) { float* A = &acc[s * 4]; A[0] += lit[s]; A[1] += lit[s] * w.x; A[2] += lit[s] * w.y; A[3] += lit[s] * w.z; }
        }
        const float m = 12.5663706f / RAYS;
        for (int s = 0; s < TERMS; s++) { float* o = &out[((size_t)s * C + c) * 4]; o[0] = acc[s * 4] * m * .25f; for (int q = 1; q < 4; q++) o[q] = acc[s * 4 + q] * m * .5f; }
        own[c] = 1;
      }
    }
  };
  vector<std::thread> th; for (int i = 0; i < TH; i++) th.emplace_back(work); for (auto& t : th) t.join();
  // points inside masonry: the mean of their filled neighbours, spreading outward two rounds, then the rest
  vector<float> have = own;
  for (int round = 0; round < 40; round++) {
    vector<float> h2 = have; bool any = false;
    for (int z = 0; z < NZ; z++) for (int y = 0; y < NY; y++) for (int x = 0; x < NX; x++) {
      size_t c = ((size_t)z * NY + y) * NX + x; if (have[c] > 0) continue;
      size_t nb[6]; int m = 0; auto tr = [&](int a, int b, int d) { if (a < 0 || b < 0 || d < 0 || a >= NX || b >= NY || d >= NZ) return; size_t q = ((size_t)d * NY + b) * NX + a; if (have[q] > 0) nb[m++] = q; };
      tr(x - 1, y, z); tr(x + 1, y, z); tr(x, y - 1, z); tr(x, y + 1, z); tr(x, y, z - 1); tr(x, y, z + 1);
      if (!m) { continue; }
      for (int s = 0; s < TERMS; s++) for (int q = 0; q < 4; q++) { float v = 0; for (int i = 0; i < m; i++) v += out[((size_t)s * C + nb[i]) * 4 + q]; out[((size_t)s * C + c) * 4 + q] = v / m; }
      h2[c] = 1; any = true;
    }
    have.swap(h2); if (!any) break;
  }
  FILE* o = fopen(argv[2], "wb"); int32_t H[6] = {1, NX, NY, NZ, TERMS, K}; float G[4] = {X0, Y0, Z0, CELL};
  fwrite(H, 4, 6, o); fwrite(G, 4, 4, o); fwrite(D.data(), 12, K, o); fwrite(out.data(), 4, out.size(), o); fwrite(own.data(), 4, C, o); fclose(o);
  fprintf(stderr, "done in %.0f s\n", std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count());
}

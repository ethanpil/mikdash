// Cloth solver for the garments (offline). Extended position-based dynamics on a triangle mesh whose rest shape is a flat
// pattern, against a body given as signed distance grids (the trunk and legs stand still, each arm turns about its
// shoulder), with friction, self-collision and a girdle that draws the cloth in round the trunk.
//   g++ -O3 -march=native -o cloth cloth.cpp ; ./cloth in.bin out.bin
// in.bin (little endian): int32 nv, nt; float32 x0[nv*3]; int32 tri[nt*3]; float32 rest[nt*3*2] (the pattern position of every
// corner); float32 inv mass[nv]; int32 band[nv] (100 + the height above the girdle's middle in 0.1 mm;
// 0 = not under it); float32 angle[nv] (where round the girdle it is gathered to; 99 = free); float32 minY[nv] (the cuffs: held up on the
// wrist once the arms are down; -9 = free); int32 nbody; per body part: int32 nv, nt, float32
// v[nv*3], int32 tri[nt*3], float32 pivot[3], float32 angle0 (rad about z), then float32 params[24] (see P below).
// out.bin: float32 x[nv*3].
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <array>
#include <vector>
#include <map>
#include <algorithm>
#include <cstdint>
using namespace std;
struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V a) { return sqrtf(dot(a, a)); }

static V closest(V p, V a, V b, V c) {
  V ab = b - a, ac = c - a, ap = p - a;
  float d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  V bp = p - b; float d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  float vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return a + ab * (d1 / (d1 - d3));
  V cp = p - c; float d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  float vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return a + ac * (d2 / (d2 - d6));
  float va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) return b + (c - b) * ((d4 - d3) / ((d4 - d3) + (d5 - d6)));
  float dn = 1 / (va + vb + vc);
  return a + ab * (vb * dn) + ac * (vc * dn);
}

struct Sdf {
  V lo; float h = 0.007f; int nx, ny, nz; vector<float> d; V pivot; float ang0, ang = 0;
  void build(const vector<V>& v, const vector<int>& t) {
    V a{1e9, 1e9, 1e9}, b{-1e9, -1e9, -1e9};
    for (auto& p : v) { a = {min(a.x, p.x), min(a.y, p.y), min(a.z, p.z)}; b = {max(b.x, p.x), max(b.y, p.y), max(b.z, p.z)}; }
    const float band = 0.045f;
    lo = a - V{band, band, band};
    nx = (b.x - a.x + 2 * band) / h + 2; ny = (b.y - a.y + 2 * band) / h + 2; nz = (b.z - a.z + 2 * band) / h + 2;
    d.assign((size_t)nx * ny * nz, band);
    vector<int> sgn((size_t)nx * ny * nz, 0);
    for (size_t k = 0; k < t.size(); k += 3) {
      V A = v[t[k]], B = v[t[k + 1]], C = v[t[k + 2]];
      int i0 = max(0, int((min({A.x, B.x, C.x}) - band - lo.x) / h)), i1 = min(nx - 1, int((max({A.x, B.x, C.x}) + band - lo.x) / h) + 1);
      int j0 = max(0, int((min({A.y, B.y, C.y}) - band - lo.y) / h)), j1 = min(ny - 1, int((max({A.y, B.y, C.y}) + band - lo.y) / h) + 1);
      int k0 = max(0, int((min({A.z, B.z, C.z}) - band - lo.z) / h)), k1 = min(nz - 1, int((max({A.z, B.z, C.z}) + band - lo.z) / h) + 1);
      for (int kk = k0; kk <= k1; kk++) for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) {
        V p = lo + V{i * h, j * h, kk * h};
        float q = len(p - closest(p, A, B, C));
        float& o = d[((size_t)kk * ny + j) * nx + i]; if (q < o) o = q;
      }
      // sign: crossings of the column through (y, z) along +x
      V n = cross(B - A, C - A);
      if (fabsf(n.x) < 1e-12f) continue;
      for (int kk = k0; kk <= k1; kk++) for (int j = j0; j <= j1; j++) {
        float y = lo.y + j * h + 1.3e-5f, z = lo.z + kk * h + 0.7e-5f;
        auto e = [&](V p, V q) { return (q.y - p.y) * (z - p.z) - (q.z - p.z) * (y - p.y); };
        float a1 = e(A, B), a2 = e(B, C), a3 = e(C, A);
        if (!((a1 >= 0 && a2 >= 0 && a3 >= 0) || (a1 <= 0 && a2 <= 0 && a3 <= 0))) continue;
        float x = A.x - (n.y * (y - A.y) + n.z * (z - A.z)) / n.x;
        int i = (int)ceilf((x - lo.x) / h); if (i < 0) i = 0;
        if (i < nx) sgn[((size_t)kk * ny + j) * nx + i] ^= 1;
      }
    }
    for (int kk = 0; kk < nz; kk++) for (int j = 0; j < ny; j++) { int s = 0; for (int i = 0; i < nx; i++) { size_t q = ((size_t)kk * ny + j) * nx + i; s ^= sgn[q]; if (s) d[q] = -d[q]; } }
  }
  float at(V p) const {
    float x = (p.x - lo.x) / h, y = (p.y - lo.y) / h, z = (p.z - lo.z) / h;
    int i = floorf(x), j = floorf(y), k = floorf(z);
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return 0.045f;
    x -= i; y -= j; z -= k;
    auto g = [&](int a, int b, int c) { return d[((size_t)(k + c) * ny + j + b) * nx + i + a]; };
    float r = 0;
    for (int c = 0; c < 2; c++) for (int b = 0; b < 2; b++) for (int a = 0; a < 2; a++) r += g(a, b, c) * (a ? x : 1 - x) * (b ? y : 1 - y) * (c ? z : 1 - z);
    return r;
  }
  V rot(V p, float s) const { float a = (ang) * s, c = cosf(a), n = sinf(a); V q = p - pivot; return V{q.x * c - q.y * n, q.x * n + q.y * c, q.z} + pivot; }
  float dist(V p, V& n) const { // world → part's rest frame
    V q = ang ? rot(p, -1) : p;
    float r = at(q); const float e = 0.004f;
    n = {at(q + V{e, 0, 0}) - at(q - V{e, 0, 0}), at(q + V{0, e, 0}) - at(q - V{0, e, 0}), at(q + V{0, 0, e}) - at(q - V{0, 0, e})};
    float l = len(n); n = l > 1e-9f ? n * (1 / l) : V{0, 1, 0};
    if (ang) { float c = cosf(ang), s = sinf(ang); n = V{n.x * c - n.y * s, n.x * s + n.y * c, n.z}; }
    return r;
  }
};
struct E2 { int a, b; float l, k; };

int main(int argc, char** argv) {
  FILE* f = fopen(argv[1], "rb");
  auto ri = [&]() { int v; if (fread(&v, 4, 1, f) != 1) exit(2); return v; };
  auto rf = [&](float* p, size_t n) { if (fread(p, 4, n, f) != n) exit(3); };
  int nv = ri(), nt = ri();
  vector<V> x(nv), v(nv, V{0, 0, 0}), p(nv);
  rf(&x[0].x, nv * 3);
  vector<int> T(nt * 3); if (fread(T.data(), 4, nt * 3, f) != (size_t)nt * 3) exit(4);
  vector<float> R(nt * 6); rf(R.data(), nt * 6);
  vector<float> w(nv); rf(w.data(), nv);
  vector<int> band(nv); if (fread(band.data(), 4, nv, f) != (size_t)nv) exit(5);
  vector<float> tang(nv), miny(nv); rf(tang.data(), nv); rf(miny.data(), nv);
  int nb = ri(); vector<Sdf> body(nb);
  for (auto& s : body) {
    int a = ri(), b = ri(); vector<V> bv(a); rf(&bv[0].x, a * 3); vector<int> bt(b * 3); if (fread(bt.data(), 4, b * 3, f) != (size_t)b * 3) exit(6);
    rf(&s.pivot.x, 3); rf(&s.ang0, 1); s.build(bv, bt);
  }
  float P[24]; rf(P, 24); fclose(f);
  // P: 0 frames, 1 substeps, 2 stretch compliance, 3 bend compliance, 4 thickness to the body, 5 self distance, 6 friction,
  //    7 frames until the arms are down, 8 girdle start frame, 9 girdle end frame, 10 girdle y, 11 half height, 12 rx, 13 rz,
  //    14 centre z, 15 air drag, 16 floor y, 17 lift (m the band is drawn up), 18 fold depth, 19 unused, 20-22 the right wrist, 23 the cuffs' largest radius
  // edges and bending pairs
  map<pair<int, int>, vector<array<int, 2>>> em; // edge → (triangle, opposite corner)
  for (int t = 0; t < nt; t++) for (int c = 0; c < 3; c++) { int a = T[t * 3 + c], b = T[t * 3 + (c + 1) % 3]; em[{min(a, b), max(a, b)}].push_back({t, c}); }
  vector<E2> st, bd;
  for (auto& kv : em) {
    float l = 0; for (auto& q : kv.second) { int t = q[0], c = q[1], d = (c + 1) % 3; l += hypotf(R[t * 6 + c * 2] - R[t * 6 + d * 2], R[t * 6 + c * 2 + 1] - R[t * 6 + d * 2 + 1]); }
    l /= kv.second.size();
    if (l < 1e-6f) continue;
    st.push_back({kv.first.first, kv.first.second, l, P[2]});
    if (kv.second.size() == 2) {
      // the two far corners, unfolded flat across the edge
      float h[2], u[2]; int o[2];
      for (int q = 0; q < 2; q++) {
        int t = kv.second[q][0], c = kv.second[q][1], d = (c + 1) % 3, e = (c + 2) % 3;
        int a = T[t * 3 + c]; bool fw = a == kv.first.first; int A = fw ? c : d, Bq = fw ? d : c;
        float ax = R[t * 6 + A * 2], ay = R[t * 6 + A * 2 + 1], bx = R[t * 6 + Bq * 2] - ax, by = R[t * 6 + Bq * 2 + 1] - ay, cx = R[t * 6 + e * 2] - ax, cy = R[t * 6 + e * 2 + 1] - ay;
        float L = hypotf(bx, by); u[q] = (bx * cx + by * cy) / L; h[q] = fabsf(bx * cy - by * cx) / L; o[q] = T[t * 3 + e];
      }
      bd.push_back({o[0], o[1], hypotf(u[0] - u[1], h[0] + h[1]), P[3]});
    }
  }
  // Gauss–Seidel order: shuffled once, so no direction is favoured
  srand(7); for (size_t i = st.size(); i > 1; i--) swap(st[i - 1], st[rand() % i]);
  for (size_t i = bd.size(); i > 1; i--) swap(bd[i - 1], bd[rand() % i]);
  // neighbours by the pattern: self-collision leaves them alone, and whatever starts closer than its distance (a gathered edge)
  const vector<V> x0 = x;
  vector<vector<int>> nbr(nv); for (auto& e : st) { nbr[e.a].push_back(e.b); nbr[e.b].push_back(e.a); }
  for (auto& e : bd) { nbr[e.a].push_back(e.b); nbr[e.b].push_back(e.a); }
  for (auto& q : nbr) sort(q.begin(), q.end());
  int frames = P[0], sub = P[1]; float dt = 1.f / 60 / sub;
  const float cell = P[5]; const int HN = 1 << 18; vector<int> head(HN), nxt(nv);
  auto hsh = [&](int a, int b, int c) { return ((unsigned)a * 73856093u ^ (unsigned)b * 19349663u ^ (unsigned)c * 83492791u) & (HN - 1); };
  vector<pair<int, int>> pairs;
  auto broad = [&](float reach) {
    pairs.clear(); fill(head.begin(), head.end(), -1);
    float c = reach;
    for (int i = 0; i < nv; i++) { int h = hsh(floorf(x[i].x / c), floorf(x[i].y / c), floorf(x[i].z / c)); nxt[i] = head[h]; head[h] = i; }
    for (int i = 0; i < nv; i++) {
      int a = floorf(x[i].x / c), b = floorf(x[i].y / c), d = floorf(x[i].z / c);
      for (int da = -1; da <= 1; da++) for (int db = -1; db <= 1; db++) for (int dd = -1; dd <= 1; dd++)
        for (int j = head[hsh(a + da, b + db, d + dd)]; j >= 0; j = nxt[j]) if (j > i) {
          V q = x[i] - x[j]; if (dot(q, q) > c * c) continue;
          V q0 = x0[i] - x0[j]; if (dot(q0, q0) < 4 * cell * cell) continue;
          if (binary_search(nbr[i].begin(), nbr[i].end(), j)) continue;
          pairs.push_back({i, j});
        }
    }
    sort(pairs.begin(), pairs.end()); pairs.erase(unique(pairs.begin(), pairs.end()), pairs.end());
  };
  for (int fr = 0; fr < frames; fr++) {
    float ta = P[7] > 0 ? min(1.f, fr / P[7]) : 1; ta = ta * ta * (3 - 2 * ta);
    for (auto& s : body) s.ang = s.ang0 * (1 - ta);
    float tg = min(1.f, max(0.f, (fr - P[8]) / max(1.f, P[9] - P[8])));
    float settle = fr > frames * 0.8f ? 0.93f : 1.f;
    broad(cell * 1.6f);
    for (int s = 0; s < sub; s++) {
      for (int i = 0; i < nv; i++) {
        if (w[i] <= 0) { p[i] = x[i]; continue; }
        v[i].y -= 9.81f * dt;
        v[i] = v[i] * (1 - P[15] * dt);
        float l = len(v[i]); if (l > 2.5f) v[i] = v[i] * (2.5f / l);
        p[i] = x[i] + v[i] * dt;
      }
      float as = P[2] / (dt * dt), ab = P[3] / (dt * dt);
      for (auto& e : st) { V d = p[e.a] - p[e.b]; float l = len(d), W = w[e.a] + w[e.b]; if (l < 1e-9f || W <= 0) continue; float k = (l - e.l) / l / (W + as); p[e.a] = p[e.a] - d * (k * w[e.a]); p[e.b] = p[e.b] + d * (k * w[e.b]); }
      for (auto& e : bd) { V d = p[e.a] - p[e.b]; float l = len(d), W = w[e.a] + w[e.b]; if (l < 1e-9f || W <= 0 || l >= e.l) continue; float k = (l - e.l) / l / (W + ab); p[e.a] = p[e.a] - d * (k * w[e.a]); p[e.b] = p[e.b] + d * (k * w[e.b]); }
      for (auto& q : pairs) { V d = p[q.first] - p[q.second]; float l2 = dot(d, d); if (l2 >= cell * cell || l2 < 1e-14f) continue; float l = sqrtf(l2), W = w[q.first] + w[q.second]; if (W <= 0) continue; float k = 0.5f * (cell - l) / l / W; p[q.first] = p[q.first] + d * (k * w[q.first]); p[q.second] = p[q.second] - d * (k * w[q.second]); }
      if (tg > 0) for (int i = 0; i < nv; i++) if (band[i]) {
        float zc = p[i].z - P[14], rr = hypotf(p[i].x / P[12], zc / P[13]);
        float lim = 1 + (1 - tg) * 1.2f; if (rr > lim) { float k = 1 + (lim / rr - 1) * 0.5f; p[i].x *= k; p[i].z = P[14] + zc * k; }
        float yy = P[10] + (band[i] - 100) * 1e-4f; p[i].y += (yy - p[i].y) * 0.05f * tg;
        if (tang[i] < 90) { // spread evenly round the girdle
          float a = atan2f(p[i].x / P[12], -(p[i].z - P[14]) / P[13]), da = tang[i] - a; if (da > 3.14159265f) da -= 6.2831853f; if (da < -3.14159265f) da += 6.2831853f;
          da *= 0.02f * tg; float c = cosf(da), n = sinf(da), X = p[i].x / P[12], Z = -(p[i].z - P[14]) / P[13]; p[i].x = (X * c + Z * n) * P[12]; p[i].z = P[14] - (Z * c - X * n) * P[13]; }
      }
      if (ta >= 1) for (int i = 0; i < nv; i++) if (miny[i] > -8) { // the cuffs: held up on the wrist and close round it
        if (p[i].y < miny[i]) p[i].y += (miny[i] - p[i].y) * 0.3f;
        float sg = p[i].x < 0 ? -1.f : 1.f; V a{sg * P[20], P[21], P[22]}, u{sg * 0.1564f, -0.9877f, 0}; V q = p[i] - a; V r = q - u * dot(q, u); float l = len(r);
        if (l > P[23]) p[i] = p[i] - r * ((1 - P[23] / l) * 0.5f); }
      for (int i = 0; i < nv; i++) if (w[i] > 0) {
        for (auto& b : body) { V n; float d = b.dist(p[i], n); if (d < P[4]) {
          p[i] = p[i] + n * (P[4] - d);
          V m = p[i] - x[i]; V tn = m - n * dot(m, n); float l = len(tn), mx = P[6] * (P[4] - d + 1e-5f); p[i] = p[i] - tn * (l < mx ? 1.f : mx / l); } }
        if (p[i].y < P[16]) p[i].y = P[16];
        v[i] = (p[i] - x[i]) * (settle / dt); x[i] = p[i];
      }
    }
    if (fr % 20 == 19) { double k = 0; for (auto& q : v) k += dot(q, q); float ms = 0; for (auto& e : st) ms = max(ms, len(x[e.a] - x[e.b]) / e.l); printf("frame %d speed %.4f max stretch %.2f pairs %zu\n", fr + 1, sqrt(k / nv), ms, pairs.size()); fflush(stdout); }
  }
  f = fopen(argv[2], "wb"); fwrite(&x[0].x, 4, nv * 3, f); fclose(f);
}

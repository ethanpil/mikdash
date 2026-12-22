// Offline fluid simulation and rendering of the smoke column of src/render/fx (driver: smoke.py).
//
//   g++ -O3 -march=native -ffast-math -pthread smoke.cpp -o smoke && ./smoke <outdir> [seed]
//
// The plume: an incompressible buoyant flow (semi-Lagrangian advection, vorticity confinement, a spectral pressure
// projection) on a 96 × 192 × 96 grid that repeats in height, fed along its axis. A grid that repeats in height is a
// piece of a tall column: its billows roll up, pull in the air round them and pinch off, and the piece tiles. Frames are
// kept in the frame of reference that rises with the smoke (the mean rise taken out, so that blending two neighbouring
// frames does not double the billows), the axis held straight, and the end of the sequence faded into its start.
//
// wood: each frame is seen side on (orthographically): the optical depth across, and the light the smoke scatters toward
// the viewer with the Sun at the left, right, above, in front of and behind the column, and the sky's share.
//
// Writes <outdir>/wood.f32 (FRAMES × H × W × 7 floats).
#include <algorithm>
#include <atomic>
#include <cmath>
#include <complex>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>
#include <vector>

typedef std::complex<float> cf;
static const float PI_F = 3.14159265358979f;

// ------------------------------------------------------------------------------------------------ grid
#ifndef FLAME   // (flame.cpp includes this file for its solver, with a grid of its own)
static const int NX = 96, NY = 192, NZ = 96;   // y is up and repeats; so do x and z (far from the plume)
#endif
static const size_t NC = (size_t)NX * NY * NZ;
static const float R = 15.f;                   // the plume's radius in cells (≈ the ribbon's local radius r)
static const float RIB = 1.6f;                 // the ribbon reaches ± RIB · R (fx/materials.js SMOKE_SIM_VS)
typedef std::vector<float> Field;
static inline size_t at(int x, int y, int z) { return ((size_t)y * NZ + z) * NX + x; }
static inline int wrapi(int i, int n) { i %= n; return i < 0 ? i + n : i; }

static int THREADS = 4;
template <class F> static void parallel(int n, F f) {
  std::atomic<int> next{0};
  auto work = [&]() { for (int i; (i = next++) < n;) f(i); };
  std::vector<std::thread> t;
  for (int k = 1; k < THREADS; k++) t.emplace_back(work);
  work();
  for (auto& th : t) th.join();
}

static inline float sample(const Field& f, float x, float y, float z) {
  float bx = std::floor(x), by = std::floor(y), bz = std::floor(z);
  float tx = x - bx, ty = y - by, tz = z - bz;
  int i0 = wrapi((int)bx, NX), j0 = wrapi((int)by, NY), k0 = wrapi((int)bz, NZ);
  int i1 = i0 + 1 == NX ? 0 : i0 + 1, j1 = j0 + 1 == NY ? 0 : j0 + 1, k1 = k0 + 1 == NZ ? 0 : k0 + 1;
  const float a = f[at(i0, j0, k0)], b = f[at(i1, j0, k0)], c = f[at(i0, j1, k0)], d = f[at(i1, j1, k0)];
  const float e = f[at(i0, j0, k1)], g = f[at(i1, j0, k1)], h = f[at(i0, j1, k1)], l = f[at(i1, j1, k1)];
  float ab = a + (b - a) * tx, cd = c + (d - c) * tx, eg = e + (g - e) * tx, hl = h + (l - h) * tx;
  float p = ab + (cd - ab) * ty, q = eg + (hl - eg) * ty;
  return p + (q - p) * tz;
}

// ------------------------------------------------------------------------------------------------ noise
static inline uint32_t hash3(int x, int y, int z, uint32_t s) {
  uint32_t h = s ^ (uint32_t)x * 0x8da6b343u ^ (uint32_t)y * 0xd8163841u ^ (uint32_t)z * 0xcb1ab31fu;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15;
  return h;
}
static inline float u01(uint32_t h) { return (h >> 8) * (1.f / 16777216.f); }
// value noise in −1..1, repeating every (px, py, pz) lattice cells
static float vnoise(float x, float y, float z, int px, int py, int pz, uint32_t seed) {
  float bx = std::floor(x), by = std::floor(y), bz = std::floor(z);
  float tx = x - bx, ty = y - by, tz = z - bz;
  tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty); tz = tz * tz * (3 - 2 * tz);
  int ix = (int)bx, iy = (int)by, iz = (int)bz;
  auto g = [&](int dx, int dy, int dz) { return u01(hash3(wrapi(ix + dx, px), wrapi(iy + dy, py), wrapi(iz + dz, pz), seed)) * 2 - 1; };
  float a = g(0, 0, 0) + (g(1, 0, 0) - g(0, 0, 0)) * tx, b = g(0, 1, 0) + (g(1, 1, 0) - g(0, 1, 0)) * tx;
  float c = g(0, 0, 1) + (g(1, 0, 1) - g(0, 0, 1)) * tx, d = g(0, 1, 1) + (g(1, 1, 1) - g(0, 1, 1)) * tx;
  float p = a + (b - a) * ty, q = c + (d - c) * ty;
  return p + (q - p) * tz;
}

// ------------------------------------------------------------------------------------------------ FFT (sizes 2^a · 3^b)
static void fftRec(cf* out, const cf* in, int n, int stride, const cf* tw, int N) {
  if (n == 1) { out[0] = in[0]; return; }
  int r = n % 2 == 0 ? 2 : 3, m = n / r;
  for (int q = 0; q < r; q++) fftRec(out + q * m, in + q * stride, m, stride * r, tw, N);
  int step = N / n;
  for (int k = 0; k < m; k++) {
    if (r == 2) {
      cf a = out[k], b = out[m + k] * tw[k * step];
      out[k] = a + b; out[m + k] = a - b;
    } else {
      cf a = out[k], b = out[m + k] * tw[k * step], c = out[2 * m + k] * tw[(2 * k * step) % N];
      cf w1 = tw[N / 3], w2 = tw[2 * N / 3];
      out[k] = a + b + c; out[m + k] = a + b * w1 + c * w2; out[2 * m + k] = a + b * w2 + c * w1;
    }
  }
}
struct Fft1 {
  int n;
  std::vector<cf> fw, bw;
  explicit Fft1(int n_) : n(n_), fw(n_), bw(n_) {
    for (int k = 0; k < n; k++) { float a = -2 * PI_F * k / n; fw[k] = cf(std::cos(a), std::sin(a)); bw[k] = std::conj(fw[k]); }
  }
};
static void fft3(std::vector<cf>& a, bool inverse) {
  static const Fft1 X(NX), Y(NY), Z(NZ);
  auto axis = [&](const Fft1& F, int lines, auto base, size_t stride) {
    parallel(lines, [&](int l) {
      thread_local std::vector<cf> in, out;
      in.resize(F.n); out.resize(F.n);
      cf* p = a.data() + base(l);
      for (int i = 0; i < F.n; i++) in[i] = p[i * stride];
      fftRec(out.data(), in.data(), F.n, 1, inverse ? F.bw.data() : F.fw.data(), F.n);
      for (int i = 0; i < F.n; i++) p[i * stride] = out[i];
    });
  };
  axis(X, NY * NZ, [](int l) { return (size_t)l * NX; }, 1);
  axis(Z, NY * NX, [](int l) { return at(l % NX, l / NX, 0); }, NX);
  axis(Y, NZ * NX, [](int l) { return at(l % NX, 0, l / NX); }, (size_t)NX * NZ);
}

// ------------------------------------------------------------------------------------------------ the simulation
struct Sim {
  Field u, v, w, T, rho, u2, v2, w2, s1, s2;
  std::vector<cf> fa, fb;
  uint32_t seed;
  float shift = 0, U = 0;  // the smoke's mean rise (cells a step) and how far it has gone
  int step = 0;
  explicit Sim(uint32_t s) : u(NC), v(NC), w(NC), T(NC), rho(NC), u2(NC), v2(NC), w2(NC), s1(NC), s2(NC), fa(NC), fb(NC), seed(s) {}

  static inline float radius(int x, int z) { float dx = x + 0.5f - NX / 2.f, dz = z + 0.5f - NZ / 2.f; return std::sqrt(dx * dx + dz * dz); }

  void advect(const Field& src, Field& dst, float sign) {
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) {
          size_t i = at(x, y, z);
          // RK2 backtrace
          float mx = x - 0.5f * sign * u[i], my = y - 0.5f * sign * v[i], mz = z - 0.5f * sign * w[i];
          float px = x - sign * sample(u, mx, my, mz), py = y - sign * sample(v, mx, my, mz), pz = z - sign * sample(w, mx, my, mz);
          dst[i] = sample(src, px, py, pz);
        }
    });
  }
  // MacCormack: advect forth and back, correct by half the error, clamp to the neighbours it came from
  void advectSharp(Field& f) {
    advect(f, s1, 1.f);
    advect(s1, s2, -1.f);
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) {
          size_t i = at(x, y, z);
          int px = (int)std::floor(x - u[i]), py = (int)std::floor(y - v[i]), pz = (int)std::floor(z - w[i]);
          float lo = 1e9f, hi = -1e9f;
          for (int c = 0; c < 8; c++) {
            float q = f[at(wrapi(px + (c & 1), NX), wrapi(py + ((c >> 1) & 1), NY), wrapi(pz + (c >> 2), NZ))];
            lo = std::min(lo, q); hi = std::max(hi, q);
          }
          float c = s1[i] + 0.5f * (f[i] - s2[i]);
          s2[i] = std::min(hi, std::max(lo, c));
        }
    });
    f.swap(s2);
  }

  void project() {
    // u + iv in one transform, w in another; in Fourier space remove the part of the velocity along the wave vector
    parallel(NY, [&](int y) { for (size_t i = at(0, y, 0); i < at(0, y, 0) + (size_t)NX * NZ; i++) { fa[i] = cf(u[i], v[i]); fb[i] = cf(w[i], 0); } });
    fft3(fa, false); fft3(fb, false);
    static std::vector<cf> U0, V0;
    U0.resize(NC); V0.resize(NC);
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) {
          cf p = fa[at(x, y, z)], n = std::conj(fa[at((NX - x) % NX, (NY - y) % NY, (NZ - z) % NZ)]);
          U0[at(x, y, z)] = 0.5f * (p + n);
          V0[at(x, y, z)] = cf(0, -0.5f) * (p - n);
        }
    });
    parallel(NY, [&](int y) {
      int ky0 = y <= NY / 2 ? y : y - NY;
      for (int z = 0; z < NZ; z++) {
        int kz0 = z <= NZ / 2 ? z : z - NZ;
        for (int x = 0; x < NX; x++) {
          int kx0 = x <= NX / 2 ? x : x - NX;
          // (the Nyquist waves have no direction: left out of the projection)
          float kx = x == NX / 2 ? 0.f : (float)kx0 / NX, ky = y == NY / 2 ? 0.f : (float)ky0 / NY, kz = z == NZ / 2 ? 0.f : (float)kz0 / NZ;
          float k2 = kx * kx + ky * ky + kz * kz;
          size_t i = at(x, y, z);
          cf a = U0[i], b = V0[i], c = fb[i];
          if (k2 > 0) {
            cf d = (a * kx + b * ky + c * kz) / k2;
            a -= d * kx; b -= d * ky; c -= d * kz;
          }
          fa[i] = a + cf(0, 1) * b;
          fb[i] = c;
        }
      }
    });
    fft3(fa, true); fft3(fb, true);
    const float n = 1.f / NC;
    parallel(NY, [&](int y) { for (size_t i = at(0, y, 0); i < at(0, y, 0) + (size_t)NX * NZ; i++) { u[i] = fa[i].real() * n; v[i] = fa[i].imag() * n; w[i] = fb[i].real() * n; } });
  }

  void confine(float eps) {
    static Field cx, cy, cz, m;
    cx.resize(NC); cy.resize(NC); cz.resize(NC); m.resize(NC);
    parallel(NY, [&](int y) {
      int yp = wrapi(y + 1, NY), ym = wrapi(y - 1, NY);
      for (int z = 0; z < NZ; z++) {
        int zp = wrapi(z + 1, NZ), zm = wrapi(z - 1, NZ);
        for (int x = 0; x < NX; x++) {
          int xp = wrapi(x + 1, NX), xm = wrapi(x - 1, NX);
          size_t i = at(x, y, z);
          cx[i] = 0.5f * ((w[at(x, yp, z)] - w[at(x, ym, z)]) - (v[at(x, y, zp)] - v[at(x, y, zm)]));
          cy[i] = 0.5f * ((u[at(x, y, zp)] - u[at(x, y, zm)]) - (w[at(xp, y, z)] - w[at(xm, y, z)]));
          cz[i] = 0.5f * ((v[at(xp, y, z)] - v[at(xm, y, z)]) - (u[at(x, yp, z)] - u[at(x, ym, z)]));
          m[i] = std::sqrt(cx[i] * cx[i] + cy[i] * cy[i] + cz[i] * cz[i]);
        }
      }
    });
    parallel(NY, [&](int y) {
      int yp = wrapi(y + 1, NY), ym = wrapi(y - 1, NY);
      for (int z = 0; z < NZ; z++) {
        int zp = wrapi(z + 1, NZ), zm = wrapi(z - 1, NZ);
        for (int x = 0; x < NX; x++) {
          int xp = wrapi(x + 1, NX), xm = wrapi(x - 1, NX);
          size_t i = at(x, y, z);
          float gx = m[at(xp, y, z)] - m[at(xm, y, z)], gy = m[at(x, yp, z)] - m[at(x, ym, z)], gz = m[at(x, y, zp)] - m[at(x, y, zm)];
          float l = std::sqrt(gx * gx + gy * gy + gz * gz) + 1e-6f;
          gx /= l; gy /= l; gz /= l;
          u[i] += eps * (gy * cz[i] - gz * cy[i]);
          v[i] += eps * (gz * cx[i] - gx * cz[i]);
          w[i] += eps * (gx * cy[i] - gy * cx[i]);
        }
      }
    });
  }

  void advance() {
    // the velocity carried by itself
    advect(u, u2, 1.f); advect(v, v2, 1.f); advect(w, w2, 1.f);
    u.swap(u2); v.swap(v2); w.swap(w2);
    // fed along the axis, unevenly and changing: hot gas and soot come off burning wood in gusts
    const int t = step;
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) {
          float r = radius(x, z);
          if (r > 0.75f * R) continue;
          size_t i = at(x, y, z);
          float g = std::exp(-(r * r) / (0.12f * R * R));
          // 8-cell gusts drifting upward with the gas
          float n = vnoise(x / 8.f, (y - 0.8f * t) / 8.f, z / 8.f + t * 0.045f, NX / 8, NY / 8, NZ / 8, seed + 1);
          float n2 = vnoise(x / 16.f + t * 0.03f, (y - 0.8f * t) / 24.f, z / 16.f, NX / 16, NY / 24, NZ / 16, seed + 2);
          float q = g * std::max(0.f, 1.f + 1.6f * n + 1.4f * n2);
          T[i] += 0.11f * q;
          rho[i] += 0.11f * q;
          u[i] += 0.035f * g * vnoise(x / 8.f, (y - 0.8f * t) / 8.f, z / 8.f + t * 0.06f, NX / 8, NY / 8, NZ / 8, seed + 3);
          w[i] += 0.035f * g * vnoise(x / 8.f, (y - 0.8f * t) / 8.f, z / 8.f + t * 0.06f, NX / 8, NY / 8, NZ / 8, seed + 4);
        }
    });
    double mean = 0;
    for (size_t i = 0; i < NC; i++) mean += T[i];
    mean /= NC;
    parallel(NY, [&](int y) { for (size_t i = at(0, y, 0); i < at(0, y, 0) + (size_t)NX * NZ; i++) v[i] += 0.075f * (T[i] - (float)mean); });
    confine(0.11f);
    project();
    advectSharp(T);
    advectSharp(rho);
    // cooling; the air far from the plume held still and clear
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) {
          size_t i = at(x, y, z);
          float s = std::min(1.f, std::max(0.f, (radius(x, z) - 1.9f * R) / (0.9f * R)));
          float k = 1.f - 0.25f * s;
          T[i] *= 0.955f * k;
          rho[i] *= 0.972f * (1.f - 0.4f * s);
          u[i] *= k; w[i] *= k;
          v[i] *= 1.f - 0.1f * s - 0.004f;
        }
    });
    double m = 0, mv = 0;
    for (size_t i = 0; i < NC; i++) { m += rho[i]; mv += rho[i] * v[i]; }
    U = m > 0 ? (float)(mv / m) : 0;
    shift += U;
    step++;
  }
};

// ------------------------------------------------------------------------------------------------ the record
static const int FRAMES = 24, FADE = 8, EVERY = 3, SPINUP = 260;
struct Rec { Field d; float shift; };

// the density of a record moved into the rising frame of reference, its axis straightened
static Field comoving(const Field& rho, float shift) {
  std::vector<float> cx(NY), cz(NY), sx(NY), sz(NY);
  for (int y = 0; y < NY; y++) {
    double m = 0, mx = 0, mz = 0;
    for (int z = 0; z < NZ; z++)
      for (int x = 0; x < NX; x++) { float q = rho[at(x, y, z)]; q *= q; m += q; mx += q * (x + 0.5 - NX / 2.0); mz += q * (z + 0.5 - NZ / 2.0); }
    cx[y] = m > 1e-9 ? (float)(mx / m) : 0; cz[y] = m > 1e-9 ? (float)(mz / m) : 0;
  }
  // only the slow wander of the axis is taken out (billows lean where they roll)
  const float sig = 1.1f * R;
  for (int y = 0; y < NY; y++) {
    float a = 0, b = 0, n = 0;
    for (int k = -(int)(3 * sig); k <= (int)(3 * sig); k++) {
      float g = std::exp(-(k * k) / (2 * sig * sig));
      a += g * cx[wrapi(y + k, NY)]; b += g * cz[wrapi(y + k, NY)]; n += g;
    }
    sx[y] = a / n; sz[y] = b / n;
  }
  Field out(NC);
  parallel(NY, [&](int y) {
    float yy = y + shift;
    float by = std::floor(yy);
    int j0 = wrapi((int)by, NY), j1 = wrapi((int)by + 1, NY);
    float t = yy - by, ox = sx[j0] + (sx[j1] - sx[j0]) * t, oz = sz[j0] + (sz[j1] - sz[j0]) * t;
    for (int z = 0; z < NZ; z++)
      for (int x = 0; x < NX; x++) out[at(x, y, z)] = sample(rho, x + ox, yy, z + oz);
  });
  return out;
}

// ------------------------------------------------------------------------------------------------ wood: the views
static const int W = 96, H = 320, CH = 7;
static const float TAU_REF = 2.4f;   // the optical depth across the column's middle that the light is baked for
static const float TAU_MAX = 6.f;    // the optical depth a stored 1 stands for

static inline float detail(float x, float y, float z, float d, uint32_t seed) {
  if (d < 0.004f) return 0.f;
  // fine eddies the grid cannot hold: the edge fretted into wisps, the body mottled (held in the rising frame)
  float wx = x + 2.2f * vnoise(x / 6.f, y / 6.f, z / 6.f, NX / 6, NY / 6, NZ / 6, seed + 11);
  float wz = z + 2.2f * vnoise(x / 6.f, y / 6.f, z / 6.f, NX / 6, NY / 6, NZ / 6, seed + 12);
  float n = 0.65f * vnoise(wx / 4.f, y / 4.f, wz / 4.f, NX / 4, NY / 4, NZ / 4, seed + 13)
          + 0.35f * vnoise(wx / 2.f, y / 2.f, wz / 2.f, NX / 2, NY / 2, NZ / 2, seed + 14);
  float thin = 1.f / (1.f + d * 2.5f);
  return std::max(0.f, d * (1.f + 0.9f * n) - 0.05f * thin * (1.f - n));
}

static inline float scatter(float tau) {
  // first scattering and two weaker, deeper orders
  return (std::exp(-tau) + 0.5f * std::exp(-0.35f * tau) + 0.25f * std::exp(-0.1f * tau)) / 1.75f;
}

static void renderWood(const std::vector<Field>& frames, float sigma, std::vector<float>& img, uint32_t seed) {
  img.assign((size_t)FRAMES * H * W * CH, 0.f);
  for (int f = 0; f < FRAMES; f++) {
    const Field& D0 = frames[f];
    Field D(NC);
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) D[at(x, y, z)] = sigma * detail((float)x, (float)y, (float)z, D0[at(x, y, z)], seed);
    });
    // optical depth toward each light: left (−x), right (+x), above (+y, the column repeats: 4 radii of it), front (+z,
    // the viewer's side), behind (−z), and below (for the sky light)
    std::vector<Field> tau(6, Field(NC, 0.f));
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++) {
        float a = 0, b = 0;
        for (int x = 0; x < NX; x++) { float h = 0.5f * D[at(x, y, z)]; tau[0][at(x, y, z)] = a + h; a += 2 * h; }
        for (int x = NX - 1; x >= 0; x--) { float h = 0.5f * D[at(x, y, z)]; tau[1][at(x, y, z)] = b + h; b += 2 * h; }
      }
      for (int x = 0; x < NX; x++) {
        float a = 0, b = 0;
        for (int z = NZ - 1; z >= 0; z--) { float h = 0.5f * D[at(x, y, z)]; tau[3][at(x, y, z)] = a + h; a += 2 * h; }
        for (int z = 0; z < NZ; z++) { float h = 0.5f * D[at(x, y, z)]; tau[4][at(x, y, z)] = b + h; b += 2 * h; }
      }
    });
    const int UP = (int)(4 * R);
    parallel(NZ, [&](int z) {
      for (int x = 0; x < NX; x++) {
        float up = 0, dn = 0;
        for (int k = 1; k <= UP; k++) up += D[at(x, wrapi(k, NY), z)];
        for (int k = 1; k <= UP; k++) dn += D[at(x, wrapi(-k, NY), z)];
        for (int y = 0; y < NY; y++) {
          tau[2][at(x, y, z)] = up + 0.5f * D[at(x, y, z)];
          tau[5][at(x, y, z)] = dn + 0.5f * D[at(x, y, z)];
          up += D[at(x, wrapi(y + 1 + UP, NY), z)] - D[at(x, wrapi(y + 1, NY), z)];
          dn += D[at(x, y, z)] - D[at(x, wrapi(y - UP, NY), z)];
        }
      }
    });
    parallel(H, [&](int j) {
      for (int i = 0; i < W; i++) {
        float acc[CH] = {0};
        float total = 0.f;
        // 2 × 2 samples a texel
        for (int sj = 0; sj < 2; sj++)
          for (int si = 0; si < 2; si++) {
            float u = (i + 0.25f + 0.5f * si) / W, vv = (j + 0.25f + 0.5f * sj) / H;
            float x = NX / 2.f + (u - 0.5f) * 2.f * RIB * R - 0.5f, y = vv * NY - 0.5f;
            // nothing may reach the ribbon's sides
            float win = std::min(1.f, std::max(0.f, (0.5f - std::fabs(u - 0.5f)) / 0.07f));
            float T1 = 1.f, sum[CH] = {0}, tt = 0;
            const float ds = 0.6f;
            for (float z = NZ / 2.f + 2.8f * R; z > NZ / 2.f - 2.8f * R; z -= ds) {
              float d = sample(D, x, y, z) * win;
              if (d <= 1e-5f) continue;
              tt += d * ds;
              float a = 1.f - std::exp(-d * ds), wgt = T1 * a;
              if (T1 > 0.003f) {
                float amb = 0;
                for (int l = 0; l < 6; l++) {
                  float t = sample(tau[l], x, y, z);
                  if (l < 5) sum[1 + l] += wgt * scatter(t);
                  amb += std::exp(-0.45f * t) * (l == 2 ? 2.f : l == 5 ? 0.5f : 1.f);
                }
                sum[6] += wgt * amb / 6.5f;
              }
              T1 *= 1.f - a;
            }
            total += tt;
            float op = 1.f - T1;
            acc[0] += op;
            for (int c = 1; c < CH; c++) acc[c] += sum[c];
          }
        float* o = img.data() + (((size_t)f * H + j) * W + i) * CH;
        o[0] = std::min(1.f, total / 4.f / TAU_MAX);
        if (acc[0] > 1e-5f) for (int c = 1; c < CH; c++) o[c] = acc[c] / acc[0];
      }
    });
    std::fprintf(stderr, "wood frame %d\n", f);
  }
}

static void save(const std::string& path, const std::vector<float>& a) {
  FILE* f = std::fopen(path.c_str(), "wb");
  if (!f) { std::perror(path.c_str()); std::exit(1); }
  std::fwrite(a.data(), sizeof(float), a.size(), f);
  std::fclose(f);
}

#ifndef FLAME
int main(int argc, char** argv) {
  if (argc < 2) { std::fprintf(stderr, "usage: smoke <outdir> [seed]\n"); return 2; }
  std::string out = argv[1];
  uint32_t seed = argc > 2 ? (uint32_t)std::atoi(argv[2]) : 5786;
  if (const char* e = std::getenv("THREADS")) THREADS = std::max(1, std::atoi(e));
  else THREADS = (int)std::max(1u, std::thread::hardware_concurrency());
  Sim S(seed);
  for (int i = 0; i < SPINUP; i++) {
    S.advance();
    if (i % 20 == 19) {
      float m = 0, vm = 0;
      for (size_t k = 0; k < NC; k++) { m = std::max(m, S.rho[k]); vm = std::max(vm, std::fabs(S.v[k])); }
      std::fprintf(stderr, "step %d rise %.3f cells/step, max v %.2f, max rho %.2f\n", i + 1, S.U, vm, m);
    }
  }
  std::vector<Rec> recs;
  float s0 = S.shift;
  for (int f = 0; f < FRAMES + FADE; f++) {
    for (int k = 0; k < EVERY; k++) S.advance();
    Rec r;
    r.shift = S.shift - s0;
    r.d = comoving(S.rho, S.shift);
    recs.push_back(std::move(r));
    std::fprintf(stderr, "record %d rise %.3f\n", f, S.U);
  }
  // the loop: the first FADE frames fade from the continuation of the last ones into the sequence's own
  std::vector<Field> frames(FRAMES);
  for (int f = 0; f < FRAMES; f++) {
    frames[f] = recs[f].d;
    if (f < FADE) {
      float w = (float)f / FADE; w = w * w * (3 - 2 * w);
      for (size_t i = 0; i < NC; i++) frames[f][i] = recs[FRAMES + f].d[i] * (1 - w) + recs[f].d[i] * w;
    }
  }
  // extinction: the column's middle TAU_REF across on average
  double sum = 0; int n = 0;
  for (int f = 0; f < FRAMES; f += 4)
    for (int y = 0; y < NY; y += 2)
      for (int x = NX / 2 - 3; x <= NX / 2 + 3; x++) {
        float t = 0;
        for (int z = 0; z < NZ; z++) t += detail((float)x, (float)y, (float)z, frames[f][at(x, y, z)], seed);
        sum += t; n++;
      }
  float sigma = TAU_REF / (float)(sum / n);
  std::fprintf(stderr, "sigma %.4f\n", sigma);
  std::vector<float> img;
  renderWood(frames, sigma, img, seed);
  save(out + "/wood.f32", img);
  std::printf("{\"period\": %.4f}\n", NY / R);
  return 0;
}
#endif

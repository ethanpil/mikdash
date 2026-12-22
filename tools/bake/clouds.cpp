// Offline volumetric renderer of a fair-weather cumulus sky seen from the ground, for env/clouds.js (driver: clouds.py).
//
//   g++ -O3 -march=native -ffast-math -pthread clouds.cpp -o clouds && ./clouds <sky> <size> <spp> <out.f32> [seed]
//
// The viewer is at the origin; x east, y south (the world's +z), h the height above the viewer. The layer lies between
// about 1.1 and 2.7 km; the Earth's curvature brings the far clouds down toward the horizon.
//
// Shape: each cloud is a cluster of spheres (a broad heap, towers over its middle, small knobs on both) cut by one common
// flat base (the lifting condensation level), warped, and swelled by cellular billows. The billows down to ~100 m are baked
// into a 30 m distance grid; the finer ones (46 / 22 / 10 m) are added while marching, from a tiling 3-D noise.
//
// Light: the optical depth toward each of 5 lights (the zenith; 15° up at azimuths E, S, W, N = +x, +y, −x, −y) is swept
// into a 60 m volume; a march sample adds a few fine steps toward the light to it, so single billows shade each other.
// Multiple scattering is approximated by four octaves of ever weaker attenuation (Wrenninge), and the "powder" term
// darkens the thin crevices seen with the light behind the viewer. The phase function is isotropic here: clouds.js adds
// the forward scattering at run time.
//
// Output: size² pixels × 7 floats, row by row (v down = south), in an azimuthal equidistant map of the sky:
//   uv = 0.5 + 0.5 · normalize(dir.x, dir.y) · zenithAngle / THETA_MAX (92°)
//   0 alpha (1 − transmittance)   1 ambient (sky seen from above, 0..1)   2 sunlight from the zenith
//   3..6 sunlight from the low light at E, S, W, N — channels 1..6 are not premultiplied by alpha
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <thread>
#include <vector>

static const float PI_F = 3.14159265358979f;
static const float THETA_MAX = 92.f * PI_F / 180.f;
static const float EARTH_R = 6371000.f;
static const float BASE = 1100.f;          // the common cloud base above the viewer, m
static const float H_LO = 1000.f, H_HI = 2800.f;
static const float EXTENT = 33000.f;       // the grid spans ± EXTENT m
static const float VOX = 30.f;
static const float CAP = 240.f;            // largest distance stored outside clouds, m
static const float LOW_EL = 15.f * PI_F / 180.f;

struct V3 { float x, y, z; };
static inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float clamp01(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static inline float smooth(float a, float b, float x) { float t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }
static inline float lerp(float a, float b, float t) { return a + (b - a) * t; }

static inline uint32_t hash3(int x, int y, int z, uint32_t s) {
  uint32_t h = s ^ (uint32_t)x * 0x8da6b343u ^ (uint32_t)y * 0xd8163841u ^ (uint32_t)z * 0xcb1ab31fu;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15;
  return h;
}
static inline float u01(uint32_t h) { return (h >> 8) * (1.f / 16777216.f); }

struct Rand {
  uint64_t s;
  explicit Rand(uint64_t seed) : s(seed * 0x9E3779B97F4A7C15ull + 1) {}
  float f() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return (float)((s >> 40) * (1.0 / 16777216.0)); }
  float range(float a, float b) { return a + (b - a) * f(); }
};

// value noise, −1..1
static float vnoise(float x, float y, float z, uint32_t seed) {
  int ix = (int)std::floor(x), iy = (int)std::floor(y), iz = (int)std::floor(z);
  float fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  auto g = [&](int dx, int dy, int dz) { return u01(hash3(ix + dx, iy + dy, iz + dz, seed)) * 2 - 1; };
  return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), fx), lerp(g(0, 1, 0), g(1, 1, 0), fx), fy),
              lerp(lerp(g(0, 0, 1), g(1, 0, 1), fx), lerp(g(0, 1, 1), g(1, 1, 1), fx), fy), fz);
}

// cellular billow: 1 at a feature point falling to 0 between them (rounded bumps, creases in the valleys)
static float billow(float x, float y, float z, uint32_t seed, int period = 0) {
  int ix = (int)std::floor(x), iy = (int)std::floor(y), iz = (int)std::floor(z);
  float best = 4.f;
  for (int dz = -1; dz <= 1; dz++)
    for (int dy = -1; dy <= 1; dy++)
      for (int dx = -1; dx <= 1; dx++) {
        int cx = ix + dx, cy = iy + dy, cz = iz + dz;
        int hx = cx, hy = cy, hz = cz;
        if (period) { hx = ((cx % period) + period) % period; hy = ((cy % period) + period) % period; hz = ((cz % period) + period) % period; }
        uint32_t h = hash3(hx, hy, hz, seed);
        float px = cx + (h & 1023) / 1023.f, py = cy + ((h >> 10) & 1023) / 1023.f, pz = cz + ((h >> 20) & 1023) / 1023.f;
        float d = (px - x) * (px - x) + (py - y) * (py - y) + (pz - z) * (pz - z);
        if (d < best) best = d;
      }
  return 1.f - std::min(1.f, std::sqrt(best));
}

// ------------------------------------------------------------------------------------------------ fine noise (tiling)
static const int FN = 128;
static const float FINE_PERIOD = 512.f;    // m
static std::vector<float> fineTex;         // metres of displacement, FN³
static void buildFine(int threads) {
  fineTex.resize((size_t)FN * FN * FN);
  std::atomic<int> next{0};
  auto work = [&]() {
    for (int z; (z = next++) < FN;)
      for (int y = 0; y < FN; y++)
        for (int x = 0; x < FN; x++) {
          float u = x / (float)FN, v = y / (float)FN, w = z / (float)FN;
          float a = billow(u * 11, v * 11, w * 11, 71, 11) - 0.33f;
          float b = billow(u * 23, v * 23, w * 23, 72, 23) - 0.33f;
          float c = billow(u * 47, v * 47, w * 47, 73, 47) - 0.33f;
          fineTex[((size_t)z * FN + y) * FN + x] = 38.f * a + 18.f * b + 7.f * c;
        }
  };
  std::vector<std::thread> t;
  for (int i = 0; i < threads; i++) t.emplace_back(work);
  for (auto& th : t) th.join();
}
static inline float fineAt(float x, float y, float z) {
  const float k = FN / FINE_PERIOD;
  float fx = x * k, fy = y * k, fz = z * k;
  float bx = std::floor(fx), by = std::floor(fy), bz = std::floor(fz);
  int ix = (int)bx & (FN - 1), iy = (int)by & (FN - 1), iz = (int)bz & (FN - 1);
  int jx = (ix + 1) & (FN - 1), jy = (iy + 1) & (FN - 1), jz = (iz + 1) & (FN - 1);
  float tx = fx - bx, ty = fy - by, tz = fz - bz;
  auto at = [&](int a, int b, int c) { return fineTex[((size_t)c * FN + b) * FN + a]; };
  return lerp(lerp(lerp(at(ix, iy, iz), at(jx, iy, iz), tx), lerp(at(ix, jy, iz), at(jx, jy, iz), tx), ty),
              lerp(lerp(at(ix, iy, jz), at(jx, iy, jz), tx), lerp(at(ix, jy, jz), at(jx, jy, jz), tx), ty), tz);
}

// ------------------------------------------------------------------------------------------------ the sky's clouds
struct Sphere { float x, y, h, r; };
struct Cloud {
  float x, y, R, H, dens;                  // centre, footprint radius, height of the heap above the base, density scale
  std::vector<Sphere> s;
};

struct SkyType {
  const char* name;
  float cover;                             // share of the ground under the clouds' footprints
  float rMin, rMax, rPow;                  // radius distribution (m); larger rPow = more small clouds
  float aspect0, aspect1;                  // height / radius
  float spacing;                           // least centre distance / (R1 + R2)
  float clump;                             // how strongly the clouds gather in patches (0..1)
  int wisps;                               // small shreds
  uint32_t seed;
};
static const SkyType SKIES[] = {
  {"few",       0.085f, 180.f,  650.f, 1.6f, 0.45f, 0.85f, 1.25f, 0.75f, 500, 11},
  {"scattered", 0.19f,  220.f, 1000.f, 1.7f, 0.55f, 1.15f, 1.05f, 0.6f,  600, 23},
  {"broken",    0.36f,  260.f, 1500.f, 1.6f, 0.55f, 1.10f, 0.8f,  0.5f,  700, 37},
};

static void makeCloud(Cloud& c, Rand& rnd, float cx, float cy, float R, float aspect) {
  c.x = cx; c.y = cy; c.R = R; c.H = std::max(90.f, R * aspect); c.dens = 1.f;
  float elong = rnd.range(1.0f, 1.45f), ang = rnd.range(-0.35f, 0.25f); // drawn out along the wind, roughly WSW–ENE
  float ca = std::cos(ang), sa = std::sin(ang);
  auto place = [&](float u, float v, float h, float r) {
    float x = u * elong, y = v / elong;
    c.s.push_back({cx + ca * x - sa * y, cy + sa * x + ca * y, BASE + h, r});
  };
  // the heap: overlapping spheres whose lower parts the base cuts off
  int nMain = 4 + (int)(rnd.f() * 5) + (int)(R / 160);
  float rm = std::min(R * 0.46f, c.H * 0.72f);
  for (int i = 0; i < nMain; i++) {
    float r = rm * rnd.range(0.6f, 1.05f);
    float a = rnd.range(0, 2 * PI_F), d = std::sqrt(rnd.f()) * std::max(0.f, R - r);
    place(d * std::cos(a), d * std::sin(a), r * rnd.range(0.0f, 0.35f), r);
  }
  // towers over an off-centre middle
  float tx = rnd.range(-0.25f, 0.25f) * R, ty = rnd.range(-0.25f, 0.25f) * R;
  int nTow = 3 + (int)(rnd.f() * 4) + (int)(R / 300);
  for (int i = 0; i < nTow; i++) {
    float z = rnd.range(0.25f, 1.0f);
    float r = R * rnd.range(0.2f, 0.36f) * (1.15f - 0.45f * z);
    float spread = R * 0.42f * (1.f - 0.6f * z);
    float a = rnd.range(0, 2 * PI_F), d = std::sqrt(rnd.f()) * spread;
    place(tx + d * std::cos(a), ty + d * std::sin(a), std::max(0.2f * r, c.H * z - r), r);
  }
  // knobs: smaller spheres half sunk in the upper faces of the others
  size_t n = c.s.size();
  int nKnob = (int)(n * 3.2f);
  for (int i = 0; i < nKnob; i++) {
    const Sphere& p = c.s[(size_t)(rnd.f() * n) % n];
    float a = rnd.range(0, 2 * PI_F), up = rnd.range(-0.1f, 1.f), q = std::sqrt(std::max(0.f, 1 - up * up));
    float r = p.r * rnd.range(0.24f, 0.46f);
    Sphere k = {p.x + p.r * 0.92f * q * std::cos(a), p.y + p.r * 0.92f * q * std::sin(a), p.h + p.r * 0.92f * up, r};
    if (k.h - BASE > r * 0.2f) c.s.push_back(k);
  }
}

static std::vector<Cloud> makeSky(const SkyType& T, uint32_t seed) {
  Rand rnd(T.seed * 977 + seed);
  std::vector<Cloud> out;
  const float dom = EXTENT - 1500.f;
  float area = PI_F * dom * dom, covered = 0;
  int tries = 0;
  while (covered < T.cover * area && tries < 400000) {
    tries++;
    float x = rnd.range(-dom, dom), y = rnd.range(-dom, dom);
    if (x * x + y * y > dom * dom) continue;
    // patches ~6 km across, stretched along the wind (cloud streets)
    float patch = 0.65f * vnoise(x / 6500.f, y / 3800.f, 0.5f, T.seed + seed) + 0.35f * vnoise(x / 2600.f, y / 1900.f, 3.5f, T.seed + seed + 9);
    float keep = clamp01(0.5f + 2.2f * patch);
    if (rnd.f() > lerp(1.f, keep, T.clump)) continue;
    float u = std::pow(rnd.f(), T.rPow);
    float R = T.rMin + (T.rMax - T.rMin) * u * lerp(0.6f, 1.f, clamp01(0.5f + 1.5f * patch));
    bool ok = true;
    for (const Cloud& o : out) {
      float d2 = (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y), m = (o.R + R) * T.spacing;
      if (d2 < m * m) { ok = false; break; }
    }
    if (!ok) continue;
    Cloud c;
    makeCloud(c, rnd, x, y, R, rnd.range(T.aspect0, T.aspect1) * lerp(0.85f, 1.15f, R / T.rMax));
    out.push_back(std::move(c));
    covered += PI_F * R * R;
  }
  // wisps: thin shreds, most of them beside a cloud
  size_t n = out.size();
  for (int i = 0; i < T.wisps; i++) {
    float x, y;
    if (rnd.f() < 0.75f && n) {
      const Cloud& o = out[(size_t)(rnd.f() * n) % n];
      float a = rnd.range(0, 2 * PI_F), d = o.R * rnd.range(0.9f, 1.7f);
      x = o.x + d * std::cos(a); y = o.y + d * std::sin(a);
    } else {
      x = rnd.range(-dom, dom); y = rnd.range(-dom, dom);
    }
    Cloud c;
    c.x = x; c.y = y; c.R = rnd.range(60.f, 170.f); c.H = c.R * 0.5f; c.dens = rnd.range(0.08f, 0.3f);
    int k = 3 + (int)(rnd.f() * 4);
    for (int j = 0; j < k; j++) {
      float r = c.R * rnd.range(0.25f, 0.5f);
      c.s.push_back({x + rnd.range(-1.f, 1.f) * c.R, y + rnd.range(-0.5f, 0.5f) * c.R, BASE + rnd.range(0.f, 0.6f) * r + 25.f, r});
    }
    out.push_back(std::move(c));
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the distance grid
struct Grid {
  int nx, nh;
  std::vector<int8_t> d;                   // distance to the cloud surface, 4 m units, < 0 inside
  std::vector<uint8_t> dens;               // density scale of the cloud at the voxel
  void init() {
    nx = (int)(2 * EXTENT / VOX) + 1; nh = (int)((H_HI - H_LO) / VOX) + 1;
    d.assign((size_t)nx * nx * nh, (int8_t)(CAP / 4));
    dens.assign((size_t)nx * nx * nh, 0);
  }
  inline size_t idx(int i, int j, int k) const { return ((size_t)k * nx + j) * nx + i; }
};

static inline float smin(float a, float b, float k) {
  float h = std::max(k - std::fabs(a - b), 0.f) / k;
  return std::min(a, b) - h * h * k * 0.25f;
}

// raster the clouds into the grid: each thread takes a band of rows (y), so no voxel is written by two
static void buildGrid(Grid& g, const std::vector<Cloud>& clouds, uint32_t seed, int threads) {
  std::atomic<int> next{0};
  const int BAND = 16;
  auto work = [&]() {
    std::vector<const Sphere*> near;
    for (int band; (band = next++) * BAND < g.nx;) {
      int j0 = band * BAND, j1 = std::min(g.nx, j0 + BAND);
      for (const Cloud& c : clouds) {
        float ext = c.R * 1.6f + CAP;
        int i0 = std::max(0, (int)((c.x - ext + EXTENT) / VOX)), i1 = std::min(g.nx - 1, (int)((c.x + ext + EXTENT) / VOX) + 1);
        int ja = std::max(j0, (int)((c.y - ext + EXTENT) / VOX)), jb = std::min(j1 - 1, (int)((c.y + ext + EXTENT) / VOX) + 1);
        if (ja > jb || i0 > i1) continue;
        int k1 = std::min(g.nh - 1, (int)((BASE + c.H * 1.35f + CAP - H_LO) / VOX) + 1);
        bool wisp = c.dens < 0.5f;
        for (int k = 0; k <= k1; k++) {
          float h = H_LO + k * VOX;
          for (int j = ja; j <= jb; j++) {
            float y = -EXTENT + j * VOX;
            for (int i = i0; i <= i1; i++) {
              float x = -EXTENT + i * VOX;
              // a slow warp so the spheres do not read as spheres
              float wx = x, wy = y, wh = h;
              float dd = CAP + 120.f;
              float dxc = x - c.x, dyc = y - c.y;
              if (dxc * dxc + dyc * dyc > ext * ext) continue;
              wx += 55.f * vnoise(x / 260.f, y / 260.f, h / 260.f, seed + 1);
              wy += 55.f * vnoise(x / 260.f, y / 260.f, h / 260.f, seed + 2);
              wh += 35.f * vnoise(x / 260.f, y / 260.f, h / 260.f, seed + 3);
              for (const Sphere& s : c.s) {
                float ax = wx - s.x, ay = wy - s.y, az = wh - s.h;
                float q = ax * ax + ay * ay + az * az, far = dd + s.r + 40.f;
                if (q > far * far) continue;
                dd = smin(dd, std::sqrt(q) - s.r, 45.f);
              }
              if (dd > CAP) continue;
              if (dd < 190.f) {
                float amp = wisp ? 1.7f : smooth(-40.f, 160.f, h - BASE) * 0.75f + 0.25f;
                float b1 = billow(x / 230.f, y / 230.f, h / 230.f, seed + 5) - 0.35f;
                float b2 = billow(x / 105.f, y / 105.f, h / 105.f, seed + 6) - 0.35f;
                dd -= amp * (95.f * b1 + 48.f * b2);
              }
              // the flat base (gently uneven)
              float base = BASE + 22.f * vnoise(x / 420.f, y / 420.f, 0.5f, seed + 7) + 26.f * vnoise(x / 140.f, y / 140.f, 0.5f, seed + 9)
                         + 14.f * vnoise(x / 62.f, y / 62.f, 0.5f, seed + 10) + (wisp ? 40.f * vnoise(x / 90.f, y / 90.f, 0.5f, seed + 8) : 0.f);
              dd = std::max(dd, base - h);
              int v = (int)std::lrint(std::max(-508.f, std::min(CAP, dd)) / 4.f);
              size_t at = g.idx(i, j, k);
              if (v < g.d[at]) g.d[at] = (int8_t)v;
              // the density scale, kept well past the surface so that it interpolates cleanly (a wisp beside a cloud
              // does not thin it)
              if (v <= 40) g.dens[at] = std::max(g.dens[at], (uint8_t)std::lrint(c.dens * 255.f));
            }
          }
        }
      }
    }
  };
  std::vector<std::thread> t;
  for (int i = 0; i < threads; i++) t.emplace_back(work);
  for (auto& th : t) th.join();
}

static Grid G;

struct Smp { float d, dens; };
static inline Smp gridAt(float x, float y, float h) {
  float fx = (x + EXTENT) / VOX, fy = (y + EXTENT) / VOX, fh = (h - H_LO) / VOX;
  if (fx < 0 || fy < 0 || fh < 0 || fx >= G.nx - 1 || fy >= G.nx - 1 || fh >= G.nh - 1) return {CAP, 1.f};
  int i = (int)fx, j = (int)fy, k = (int)fh;
  float tx = fx - i, ty = fy - j, tz = fh - k;
  size_t a = G.idx(i, j, k), dy = (size_t)G.nx, dz = (size_t)G.nx * G.nx;
  const int8_t* p = G.d.data() + a;
  float v = lerp(lerp(lerp(p[0], p[1], tx), lerp(p[dy], p[dy + 1], tx), ty),
                 lerp(lerp(p[dz], p[dz + 1], tx), lerp(p[dz + dy], p[dz + dy + 1], tx), ty), tz) * 4.f;
  const uint8_t* n = G.dens.data() + a;
  float m = lerp(lerp(lerp(n[0], n[1], tx), lerp(n[dy], n[dy + 1], tx), ty),
                 lerp(lerp(n[dz], n[dz + 1], tx), lerp(n[dz + dy], n[dz + dy + 1], tx), ty), tz);
  return {v, m / 255.f};
}

static const float SIGMA = 0.065f;         // extinction of dense cloud, 1/m
// extinction at a point, given its grid sample (the fine billows and fringe are added here)
static inline float density(const Smp& s, float x, float y, float h) {
  if (s.d > 40.f) return 0.f;
  float up = h - BASE;
  float amp = 0.35f + 0.65f * smooth(0.f, 140.f, up);
  float d = s.d - amp * fineAt(x + 0.31f * h, y - 0.17f * h, h + 0.11f * x);
  if (d >= 0.f) return 0.f;
  // crisp on top, softer and thinner toward the base
  float ramp = lerp(55.f, 22.f, smooth(20.f, 250.f, up));
  return SIGMA * s.dens * clamp01(-d / ramp) * lerp(0.55f, 1.15f, smooth(0.f, 450.f, up)) * smooth(-8.f, 22.f, up);
}

// ------------------------------------------------------------------------------------------------ light volumes
static const float LVOX = 60.f;
struct LightVol {
  int nx, nh;
  V3 L;
  std::vector<float> tau;
  inline float at(float x, float y, float h) const {
    float fx = (x + EXTENT) / LVOX, fy = (y + EXTENT) / LVOX, fh = (h - H_LO) / LVOX;
    if (fh >= nh - 1 || fx < 0 || fy < 0 || fx >= nx - 1 || fy >= nx - 1) return 0.f;
    if (fh < 0) fh = 0;
    int i = (int)fx, j = (int)fy, k = (int)fh;
    float tx = fx - i, ty = fy - j, tz = fh - k;
    const float* p = tau.data() + ((size_t)k * nx + j) * nx + i;
    size_t dy = nx, dz = (size_t)nx * nx;
    return lerp(lerp(lerp(p[0], p[1], tx), lerp(p[dy], p[dy + 1], tx), ty),
                lerp(lerp(p[dz], p[dz + 1], tx), lerp(p[dz + dy], p[dz + dy + 1], tx), ty), tz);
  }
  // sweep from the top layer down: each voxel = the depth at the point one layer up toward the light + the segment to it
  void build(V3 dir, int threads) {
    L = dir;
    nx = (int)(2 * EXTENT / LVOX) + 1; nh = (int)((H_HI - H_LO) / LVOX) + 1;
    tau.assign((size_t)nx * nx * nh, 0.f);
    float ds = LVOX / std::max(dir.z, 0.05f);
    int ns = std::max(2, (int)(ds / 28.f));
    for (int k = nh - 2; k >= 0; k--) {
      std::atomic<int> next{0};
      float h = H_LO + k * LVOX;
      auto work = [&]() {
        for (int j; (j = next++) < nx;) {
          float y = -EXTENT + j * LVOX;
          for (int i = 0; i < nx; i++) {
            float x = -EXTENT + i * LVOX;
            float acc = 0;
            for (int q = 0; q < ns; q++) {
              float t = (q + 0.5f) / ns * ds;
              float px = x + dir.x * t, py = y + dir.y * t, ph = h + dir.z * t;
              Smp s = gridAt(px, py, ph);
              if (s.d < 10.f) acc += SIGMA * s.dens * clamp01((10.f - s.d) / 50.f);
            }
            tau[((size_t)k * nx + j) * nx + i] = acc * ds / ns + at(x + dir.x * ds, y + dir.y * ds, h + LVOX + 0.01f);
          }
        }
      };
      std::vector<std::thread> t;
      for (int i = 0; i < threads; i++) t.emplace_back(work);
      for (auto& th : t) th.join();
    }
  }
};

static const int NL = 5;
static LightVol LV[NL];

// ------------------------------------------------------------------------------------------------ the march
struct Px { float c[7]; };

static inline float multiScatter(float tau) {
  // Wrenninge's octaves: each further order of scattering is weaker and reaches deeper
  float s = std::exp(-tau) + 0.55f * std::exp(-0.42f * tau) + 0.30f * std::exp(-0.16f * tau) + 0.17f * std::exp(-0.055f * tau);
  return s / 2.02f;
}

static Px march(V3 dir, float jitter) {
  Px out;
  std::memset(out.c, 0, sizeof out.c);
  float cz = dir.z, hz = std::sqrt(dir.x * dir.x + dir.y * dir.y);
  // height above the curved ground at distance t: t·cz + (t·hz)² / 2R
  auto distTo = [&](float h) {
    float a = hz * hz / (2 * EARTH_R);
    float q = cz + std::sqrt(std::max(0.f, cz * cz + 4 * a * h)); // (the stable root: no cancellation near the zenith)
    return q > 1e-6f ? 2 * h / q : 1e9f;
  };
  float t = distTo(H_LO), tEnd = std::min(distTo(H_HI), 48000.f);
  if (!(t < tEnd)) return out;
  float T = 1.f, acc[6] = {0, 0, 0, 0, 0, 0};
  float cosV[NL];
  for (int l = 0; l < NL; l++) cosV[l] = dir.x * LV[l].L.x + dir.y * LV[l].L.y + dir.z * LV[l].L.z;
  float phase = jitter;                    // every sample is moved by its own fraction of a step: no contour bands
  while (t < tEnd && T > 0.004f) {
    float x = dir.x * t, y = dir.y * t, h = t * cz + (t * hz) * (t * hz) / (2 * EARTH_R);
    float step = std::max(9.f, t * 0.0022f);
    Smp s = gridAt(x, y, h);
    if (s.d > 40.f) {
      // nothing near: stride by the distance to the nearest surface
      t += std::max(step, (s.d - 34.f) * 0.75f);
      continue;
    }
    phase += 0.6180339f; phase -= std::floor(phase);
    float tj = t + (phase - 0.5f) * step;
    x = dir.x * tj; y = dir.y * tj; h = tj * cz + (tj * hz) * (tj * hz) / (2 * EARTH_R);
    s = gridAt(x, y, h);
    float sig = density(s, x, y, h);
    if (sig > 0) {
      float a = 1.f - std::exp(-sig * step), w = T * a;
      float tauUp = 0;
      // a real base is mottled, darker where the cloud over it is deeper: patches of ~200 and ~70 m, seen only from below
      float under = 1.f - smooth(50.f, 280.f, h - BASE);
      float mottle = 1.f + under * (0.55f * vnoise(x / 190.f, y / 190.f, h / 400.f, 9001) + 0.35f * vnoise(x / 75.f, y / 75.f, h / 200.f, 9002));
      for (int l = 0; l < NL; l++) {
        const V3 L = LV[l].L;
        // fine steps toward the light, then the swept volume
        static const float AT[4] = {7.f, 22.f, 50.f, 95.f}, LEN[4] = {12.f, 20.f, 36.f, 56.f};
        float tau = 0, nearTau = 0;
        for (int q = 0; q < 4; q++) {
          float px = x + L.x * AT[q], py = y + L.y * AT[q], ph = h + L.z * AT[q];
          Smp sq = gridAt(px, py, ph);
          float v = density(sq, px, py, ph) * LEN[q];
          tau += v;
          if (q < 2) nearTau += v;
        }
        tau += LV[l].at(x + L.x * 124.f, y + L.y * 124.f, h + L.z * 124.f);
        if (l == 0) tauUp = tau;
        float S = multiScatter(tau);
        // powder: with the light behind the viewer, a point with little cloud toward the light (a thin edge, a crease's
        // lip) returns less than the thick billow beside it
        float away = 0.5f - 0.5f * cosV[l];
        float powder = 1.f - std::exp(-1.1f * (nearTau + sig * 14.f));
        S *= 1.f - 0.45f * away * (1.f - powder);
        acc[1 + l] += w * S * mottle;
      }
      // the sky from above: what the cloud over the point lets through, and a little that wraps round from the sides
      float amb = 0.16f + 0.56f * std::exp(-0.11f * tauUp) + 0.28f * smooth(0.f, 500.f, h - BASE);
      acc[0] += w * std::min(1.f, amb * (mottle + 0.35f * under * (mottle - 1.f)));
      T *= 1.f - a;
    }
    t += step;
  }
  float alpha = T <= 0.004f ? 1.f : 1.f - T;
  out.c[0] = alpha;
  float cov = 1.f - T;
  if (cov > 1e-5f) for (int k = 0; k < 6; k++) out.c[1 + k] = acc[k] / cov;
  return out;
}

int main(int argc, char** argv) {
  if (argc < 5) { std::fprintf(stderr, "usage: clouds <few|scattered|broken> <size> <spp-side> <out.f32> [seed]\n"); return 2; }
  const SkyType* T = nullptr;
  for (const SkyType& s : SKIES) if (std::string(s.name) == argv[1]) T = &s;
  if (!T) { std::fprintf(stderr, "unknown sky %s\n", argv[1]); return 2; }
  int N = std::atoi(argv[2]), S = std::atoi(argv[3]);
  uint32_t seed = argc > 5 ? (uint32_t)std::atoi(argv[5]) : 1;
  int threads = (int)std::max(1u, std::thread::hardware_concurrency());

  buildFine(threads);
  std::vector<Cloud> clouds = makeSky(*T, seed);
  G.init();
  buildGrid(G, clouds, seed * 131 + T->seed, threads);
  std::fprintf(stderr, "[%s] %zu clouds, grid %d x %d x %d\n", T->name, clouds.size(), G.nx, G.nx, G.nh);
  float c = std::cos(LOW_EL), s = std::sin(LOW_EL);
  V3 lights[NL] = {{0, 0, 1}, {c, 0, s}, {0, c, s}, {-c, 0, s}, {0, -c, s}};
  for (int l = 0; l < NL; l++) LV[l].build(lights[l], threads);
  std::fprintf(stderr, "[%s] light volumes done\n", T->name);

  std::vector<float> img((size_t)N * N * 7, 0.f);
  std::atomic<int> next{0};
  auto work = [&]() {
    for (int j; (j = next++) < N;) {
      for (int i = 0; i < N; i++) {
        float acc[7] = {0, 0, 0, 0, 0, 0, 0};
        for (int sy = 0; sy < S; sy++)
          for (int sx = 0; sx < S; sx++) {
            float u = (i + (sx + 0.5f) / S) / N * 2 - 1, v = (j + (sy + 0.5f) / S) / N * 2 - 1;
            float r = std::sqrt(u * u + v * v);
            if (r > 1.0f) continue;
            float th = r * THETA_MAX;
            float k = r > 1e-6f ? std::sin(th) / r : THETA_MAX;
            V3 dir = {u * k, v * k, std::cos(th)};
            if (dir.z < -0.03f) continue;
            Px p = march(dir, u01(hash3(i * S + sx, j * S + sy, 7, 5)));
            acc[0] += p.c[0];
            for (int q = 1; q < 7; q++) acc[q] += p.c[0] * p.c[q];
          }
        float* o = img.data() + ((size_t)j * N + i) * 7;
        o[0] = acc[0] / (S * S);
        if (acc[0] > 1e-5f) for (int q = 1; q < 7; q++) o[q] = acc[q] / acc[0];
      }
      if (j % 256 == 0) std::fprintf(stderr, "[%s] row %d\n", T->name, j);
    }
  };
  std::vector<std::thread> th;
  for (int i = 0; i < threads; i++) th.emplace_back(work);
  for (auto& t : th) t.join();
  FILE* f = std::fopen(argv[4], "wb");
  if (!f) { std::perror(argv[4]); return 1; }
  std::fwrite(img.data(), sizeof(float), img.size(), f);
  std::fclose(f);
  return 0;
}

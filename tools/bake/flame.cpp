// Offline simulation and rendering of a wood fire's flames for src/render/fx (driver: flame.py); the solver is smoke.cpp's.
//
//   g++ -O3 -march=native -ffast-math -pthread flame.cpp -o flame && ./flame <outdir> [seed]
//
// Gas comes off a bed of burning wood in patches, burns as it rises, glows with its soot while it is hot, and cools. The
// grid repeats, so everything is quenched near its top. Seen side on through the emitting, absorbing soot: for each frame
// the share of the view the flame covers (1 − e^−τ) and the mean temperature of the light that leaves it (0 dull red …
// 1 bright yellow), premultiplied. Writes <outdir>/flame.f32 (FRAMES × H × W × 2).
#define FLAME 1
#ifdef DRAFT
static const int NX = 64, NY = 96, NZ = 64;
#else
static const int NX = 96, NY = 144, NZ = 96;
#endif
#include "smoke.cpp"

static const int FW = 96, FH = 144, FFRAMES = 48, FFADE = 12, FEVERY = 2;
static const float SC = NX / 96.f;                 // (a draft's cell is larger: speeds and lengths in cells shrink with it)

struct Fire {
  Sim S;
  Field F;                                         // unburnt gas; S.T the heat, S.rho the soot
  explicit Fire(uint32_t seed) : S(seed), F(NC, 0.f) {}
  void advance() {
    Sim& s = S;
    s.advect(s.u, s.u2, 1.f); s.advect(s.v, s.v2, 1.f); s.advect(s.w, s.w2, 1.f);
    s.u.swap(s.u2); s.v.swap(s.v2); s.w.swap(s.w2);
    const float t = (float)s.step;
    const float RB = 0.27f * NX, y0 = 3.f * SC, y1 = 10.f * SC;
    parallel(NY, [&](int y) {
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) {
          size_t i = at(x, y, z);
          float r = Sim::radius(x, z);
          if (y >= y0 && y < y1 && r < RB * 1.25f) {
            // patches of gas between the logs: some places burn hard, some hardly, and they change slowly
            float n = vnoise(x / (9.f * SC), t * 0.010f, z / (9.f * SC), 4096, 4096, 4096, s.seed + 1);
            float n2 = vnoise(x / (20.f * SC), t * 0.022f + 50.f, z / (20.f * SC), 4096, 4096, 4096, s.seed + 2);
            float edge = 1.f - (r / RB) * (r / RB);
            float q = std::max(0.f, 0.28f + 1.7f * n + 1.2f * n2) * std::max(0.f, std::min(1.f, 0.25f + 1.2f * edge));
            F[i] = std::max(F[i], std::min(1.6f, 1.5f * q));
            s.T[i] = std::max(s.T[i], 0.6f * std::min(1.f, q));
          }
          // burning: gas to heat and soot
          float b = std::min(F[i], (0.05f + 0.10f * std::min(1.f, s.T[i])) / SC * 0.75f);
          F[i] -= b;
          s.T[i] += 1.5f * b;
          s.rho[i] += 2.0f * b;
        }
    });
    double mean = 0;
    for (size_t i = 0; i < NC; i++) mean += s.T[i];
    mean /= NC;
    parallel(NY, [&](int y) { for (size_t i = at(0, y, 0); i < at(0, y, 0) + (size_t)NX * NZ; i++) s.v[i] += 0.155f * SC * (s.T[i] - (float)mean); });
    s.confine(0.16f);
    s.project();
    s.advectSharp(s.T); s.advectSharp(s.rho); s.advectSharp(F);
    parallel(NY, [&](int y) {
      float top = std::min(1.f, std::max(0.f, (y - 0.86f * NY) / (0.1f * NY))), low = y < 2 ? 0.6f : 0.f;
      for (int z = 0; z < NZ; z++)
        for (int x = 0; x < NX; x++) {
          size_t i = at(x, y, z);
          float side = std::min(1.f, std::max(0.f, (Sim::radius(x, z) - 0.42f * NX) / (0.08f * NX)));
          float k = 1.f - std::max(std::max(top, low), side) * 0.5f;
          float T = s.T[i];
          s.T[i] = std::max(0.f, T - (0.018f * T * T * T + 0.007f + 0.010f * T) / SC) * k;
          // soot burns out where it is hot, unseen where it is cold
          s.rho[i] *= (1.f - 0.055f / SC) * k;
          F[i] *= k;
          float q = 1.f - 0.6f * std::max(top, low), h = 1.f - 0.12f * side;
          s.u[i] *= h; s.w[i] *= h; s.v[i] *= q * (1.f - 0.004f);
          if (side > 0.f) s.v[i] *= 1.f - 0.08f * side;
        }
    });
    s.step++;
  }
};

int main(int argc, char** argv) {
  if (argc < 2) return 2;
  THREADS = std::getenv("THREADS") ? std::max(1, std::atoi(std::getenv("THREADS"))) : 4;
  uint32_t seed = argc > 2 ? (uint32_t)std::atoi(argv[2]) : 23;
  Fire W(seed);
  int spin = (int)(170 * SC);
  for (int i = 0; i < spin; i++) W.advance();
  std::vector<std::vector<float>> rec;
  const int EV = std::max(1, (int)std::lround(FEVERY * SC + 0.2f));
  for (int f = 0; f < FFRAMES + FFADE; f++) {
    for (int k = 0; k < EV; k++) W.advance();
    const Field &T = W.S.T, &Q = W.S.rho;
    std::vector<float> img((size_t)FH * FW * 2, 0.f);
    float vm = 0;
    if (f % 10 == 0) { for (size_t i = 0; i < NC; i++) vm = std::max(vm, W.S.v[i]); std::fprintf(stderr, "frame %d max v %.2f\n", f, vm); }
    parallel(FH, [&](int j) {
      for (int i = 0; i < FW; i++) {
        float acc = 0, tem = 0;
        for (int q = 0; q < 4; q++) {
          float x = (i + 0.25f + 0.5f * (q & 1)) / FW * NX - 0.5f, y = (j + 0.25f + 0.5f * (q >> 1)) / FH * NY - 0.5f;
          float thru = 1.f, em = 0.f;
          for (float z = NZ - 2.f; z > 1.f; z -= 0.75f) {
            float t = sample(T, x, y, z), d = sample(Q, x, y, z);
            float hot = (t - 0.2f) / 0.35f; hot = std::min(1.f, std::max(0.f, hot)); hot = hot * hot * (3 - 2 * hot);
            float k = 1.f - std::exp(-0.36f * d * hot * 0.75f / SC);
            em += thru * k * std::min(1.f, std::max(0.f, (t - 0.25f) / 0.95f));
            thru *= 1.f - k;
          }
          acc += 1.f - thru; tem += em;
        }
        img[((size_t)j * FW + i) * 2] = acc / 4; img[((size_t)j * FW + i) * 2 + 1] = tem / 4;
      }
    });
    rec.push_back(std::move(img));
  }
  std::string path = std::string(argv[1]) + "/flame.f32";
  FILE* fp = std::fopen(path.c_str(), "wb");
  for (int f = 0; f < FFRAMES; f++) {
    auto& a = rec[f];
    if (f < FFADE) { float w = (float)f / FFADE; w = w * w * (3 - 2 * w); for (size_t i = 0; i < a.size(); i++) a[i] = rec[FFRAMES + f][i] * (1 - w) + a[i] * w; }
    std::fwrite(a.data(), 4, a.size(), fp);
  }
  std::fclose(fp);
}

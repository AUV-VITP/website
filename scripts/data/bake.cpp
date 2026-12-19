// Path-traced lighting for the lab interior. Reads the triangles written by bake-export.ts, writes irradiance for every
// light-map texel and every vertex-lit point.   clang++ -O3 -ffast-math -std=c++17 -pthread bake.cpp -o bake
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <thread>
#include <tuple>
#include <vector>
struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; } static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; } static V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; } static V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static V norm(V a) { float l = std::sqrt(dot(a, a)); return l > 0 ? a * (1 / l) : a; } static float lum(V a) { return .3f * a.x + .6f * a.y + .1f * a.z; }
struct Rng { uint64_t s; float f() { s ^= s >> 12; s ^= s << 25; s ^= s >> 27; return (float)((s * 2685821657736338717ull) >> 40) / 16777216.f; } };
struct Tri { V a, e1, e2, n, c, g; };
struct Node { float lo[3], hi[3]; int l, n; };
std::vector<Tri> T; std::vector<Node> B; struct Light { int t; float area, p; }; std::vector<Light> L;
// lamps in clusters of about half a metre, and for every metre of the building a table of how much each cluster matters there
struct Cluster { V c; float p; int a, n; }; std::vector<Cluster> K; std::vector<float> inK, grid; float glo[3]; int gn[3];
static const float* cellAt(V p) { int i[3]; for (int k = 0; k < 3; k++) i[k] = std::min(gn[k] - 1, std::max(0, (int)((&p.x)[k] - glo[k]))); return &grid[((size_t)(i[2] * gn[1] + i[1]) * gn[0] + i[0]) * K.size()]; }
static void build(int id, int l, int r, std::vector<V>& cen) {
  Node& q = B[id]; for (int k = 0; k < 3; k++) q.lo[k] = 1e9, q.hi[k] = -1e9; float cl[3] = {1e9, 1e9, 1e9}, ch[3] = {-1e9, -1e9, -1e9};
  for (int i = l; i < r; i++) { const Tri& t = T[i]; V p[3] = {t.a, t.a + t.e1, t.a + t.e2}; for (V v : p) { float* f = &v.x; for (int k = 0; k < 3; k++) q.lo[k] = std::min(q.lo[k], f[k]), q.hi[k] = std::max(q.hi[k], f[k]); } float* f = &cen[i].x; for (int k = 0; k < 3; k++) cl[k] = std::min(cl[k], f[k]), ch[k] = std::max(ch[k], f[k]); }
  auto leaf = [&] { q.l = l; q.n = r - l; }; if (r - l <= 3) return leaf();
  float best = 1e30; int bx = -1, bs = 0; const int N = 16;
  for (int x = 0; x < 3; x++) { if (ch[x] - cl[x] < 1e-5) continue; float lo[N][3], hi[N][3]; int cnt[N] = {}; for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) lo[i][k] = 1e9, hi[i][k] = -1e9;
    for (int i = l; i < r; i++) { int b = std::min(N - 1, (int)(((&cen[i].x)[x] - cl[x]) / (ch[x] - cl[x]) * N)); cnt[b]++; const Tri& t = T[i]; V p[3] = {t.a, t.a + t.e1, t.a + t.e2}; for (V v : p) for (int k = 0; k < 3; k++) lo[b][k] = std::min(lo[b][k], (&v.x)[k]), hi[b][k] = std::max(hi[b][k], (&v.x)[k]); }
    for (int s = 1; s < N; s++) { float c = 0; for (int side = 0; side < 2; side++) { float a[3] = {1e9, 1e9, 1e9}, b[3] = {-1e9, -1e9, -1e9}; int n = 0; for (int i = side ? s : 0; i < (side ? N : s); i++) { n += cnt[i]; for (int k = 0; k < 3; k++) a[k] = std::min(a[k], lo[i][k]), b[k] = std::max(b[k], hi[i][k]); } if (!n) { c = 1e30; break; } float d0 = b[0] - a[0], d1 = b[1] - a[1], d2 = b[2] - a[2]; c += n * (d0 * d1 + d1 * d2 + d2 * d0); } if (c < best) best = c, bx = x, bs = s; } }
  if (bx < 0) return leaf(); int m = l; for (int i = l; i < r; i++) { int b = std::min(N - 1, (int)(((&cen[i].x)[bx] - cl[bx]) / (ch[bx] - cl[bx]) * N)); if (b < bs) { std::swap(T[i], T[m]); std::swap(cen[i], cen[m]); m++; } }
  if (m == l || m == r) return leaf(); int c = B.size(); B.push_back({}); B.push_back({}); B[id].l = c; B[id].n = 0; build(c, l, m, cen); build(c + 1, m, r, cen);
}
static bool trace(V o, V d, float tmax, bool any, int& hit, float& ht) {
  float inv[3] = {1 / d.x, 1 / d.y, 1 / d.z}; int st[64], sp = 0; st[sp++] = 0; hit = -1; ht = tmax; const float* O = &o.x;
  while (sp) { const Node& q = B[st[--sp]]; float a = 0, b = ht; for (int k = 0; k < 3; k++) { float t0 = (q.lo[k] - O[k]) * inv[k], t1 = (q.hi[k] - O[k]) * inv[k]; a = std::max(a, std::min(t0, t1)); b = std::min(b, std::max(t0, t1)); } if (a > b * 1.00001f) continue;
    if (!q.n) { int f = q.l, s = q.l + 1; const Node &x = B[f], &y = B[s]; float dx = 0; for (int k = 0; k < 3; k++) dx += ((x.lo[k] + x.hi[k]) - (y.lo[k] + y.hi[k])) * (&d.x)[k]; if (dx > 0) std::swap(f, s); st[sp++] = s; st[sp++] = f; continue; }
    for (int i = q.l; i < q.l + q.n; i++) { const Tri& t = T[i]; V p = cross(d, t.e2); float det = dot(t.e1, p); if (std::fabs(det) < 1e-12f) continue; float iv = 1 / det; V s = o - t.a; float u = dot(s, p) * iv; if (u < 0 || u > 1) continue; V qv = cross(s, t.e1); float v = dot(d, qv) * iv; if (v < 0 || u + v > 1) continue; float w = dot(t.e2, qv) * iv; if (w > 1e-4f && w < ht) { ht = w; hit = i; if (any) return true; } } }
  return hit >= 0;
}
static V sea(V d) { float k = std::min(1.f, std::max(0.f, d.y * .9f + .35f)); return V{.02f, .13f, .20f} * (1 - k) + V{.30f, 1.35f, 1.75f} * k; }
static V cosdir(V n, Rng& r) { float u = r.f(), p = r.f() * 6.2831853f, s = std::sqrt(u); V t = std::fabs(n.x) > .6f ? V{0, 1, 0} : V{1, 0, 0}; V a = norm(cross(n, t)), b = cross(n, a); return norm(a * (s * std::cos(p)) + b * (s * std::sin(p)) + n * std::sqrt(1 - u)); }
/** light reaching p directly from the lamps: choose one of several candidates by how much it would give, then check it is not blocked */
static V direct(V p, V n, Rng& r) { const int M = 6; const float* cdf = cellAt(p); const int nk = K.size(); float W = 0, wsel = 0; V sel{0, 0, 0}, dir{0, 0, 0}; float dist = 0;
  for (int i = 0; i < M; i++) { int k = std::min(nk - 1, (int)(std::lower_bound(cdf, cdf + nk, r.f()) - cdf)); const Cluster& q0 = K[k]; float pk = cdf[k] - (k ? cdf[k - 1] : 0); if (pk <= 0) continue; int j = std::min(q0.n - 1, (int)(std::lower_bound(&inK[q0.a], &inK[q0.a] + q0.n, r.f()) - &inK[q0.a])); const Light& l = L[q0.a + j]; float pl = pk * l.p; const Tri& t = T[l.t]; float a = r.f(), b = r.f(); if (a + b > 1) a = 1 - a, b = 1 - b; V q = t.a + t.e1 * a + t.e2 * b, d = q - p; float d2 = dot(d, d), D = std::sqrt(d2); d = d * (1 / D); float c0 = dot(n, d), c1 = -dot(t.n, d); if (c0 <= 0 || c1 <= 0) continue; float g = c0 * c1 / std::max(d2, .0009f); V f = t.g * g; float w = lum(f) * l.area / pl; W += w; if (r.f() * W < w) { sel = f; wsel = lum(f); dir = d; dist = D; } }
  if (W <= 0 || wsel <= 0) return {0, 0, 0}; int h; float t; if (trace(p, dir, dist - .002f, true, h, t)) return {0, 0, 0}; return sel * (W / (M * wsel)); }
static V gather(V p, V n, int spp, Rng& r, float& bad) { V sum{0, 0, 0}; int back = 0;
  for (int s = 0; s < spp; s++) { V thr{1, 1, 1}, o = p + n * .0015f, m = n, acc = direct(o, m, r); for (int b = 0; b < 5; b++) { V d = cosdir(m, r); int h; float t; if (!trace(o, d, 1e9, false, h, t)) { acc = acc + thr * sea(d) * 3.14159f; break; } const Tri& q = T[h]; if (dot(q.n, d) > 0) { if (!b) back++; break; } if (lum(q.g) > 0) { break; } thr = thr * q.c; if (b > 1) { float pk = std::min(.95f, lum(thr) * 1.6f); if (r.f() > pk) break; thr = thr * (1 / pk); } o = o + d * t + q.n * .0015f; m = q.n; V e = thr * direct(o, m, r); float le = lum(e); acc = acc + (le > 4 ? e * (4 / le) : e); } float l = lum(acc); if (l > 60) acc = acc * (60 / l); sum = sum + acc; }
  bad = (float)back / spp; return sum * (1.f / spp); }
int main(int c, char** v) { const char* in = v[1]; int spp = atoi(v[3]); FILE* f = fopen(in, "rb"); int H[4]; fread(H, 4, 4, f); int nt = H[0], nc = H[1], nv = H[2], A = H[3];
  std::vector<float> td(nt * 15), cd(nc * 16), vd(nv * 6); fread(td.data(), 4, td.size(), f); fread(cd.data(), 4, cd.size(), f); fread(vd.data(), 4, vd.size(), f); fclose(f);
  for (int i = 0; i < nt; i++) { float* q = &td[i * 15]; Tri t; t.a = {q[0], q[1], q[2]}; t.e1 = V{q[3], q[4], q[5]} - t.a; t.e2 = V{q[6], q[7], q[8]} - t.a; V x = cross(t.e1, t.e2); if (dot(x, x) < 1e-16f) continue; t.n = norm(x); t.c = {q[9], q[10], q[11]}; t.g = {q[12], q[13], q[14]}; T.push_back(t); }
  std::vector<V> cen; for (auto& t : T) cen.push_back(t.a + (t.e1 + t.e2) * (1 / 3.f)); B.reserve(T.size() * 2 + 4); B.push_back({}); build(0, 0, T.size(), cen);
  std::map<std::tuple<int, int, int>, std::vector<Light>> bins; for (int i = 0; i < (int)T.size(); i++) if (lum(T[i].g) > 0) { V x = cross(T[i].e1, T[i].e2); float a = .5f * std::sqrt(dot(x, x)); V c = T[i].a + (T[i].e1 + T[i].e2) * (1 / 3.f); bins[{(int)std::floor(c.x / .5f), (int)std::floor(c.y / .5f), (int)std::floor(c.z / .5f)}].push_back({i, a, a * lum(T[i].g)}); }
  for (auto& [k, v2] : bins) { Cluster c{{0, 0, 0}, 0, (int)L.size(), (int)v2.size()}; for (auto& l : v2) { c.p += l.p; c.c = c.c + (T[l.t].a + (T[l.t].e1 + T[l.t].e2) * (1 / 3.f)) * l.p; } c.c = c.c * (1 / c.p); float s = 0; for (auto l : v2) { l.p /= c.p; s += l.p; inK.push_back(s); L.push_back(l); } K.push_back(c); }
  for (int k = 0; k < 3; k++) { glo[k] = B[0].lo[k] - .01f; gn[k] = (int)std::ceil(B[0].hi[k] - glo[k]) + 1; } grid.resize((size_t)gn[0] * gn[1] * gn[2] * K.size());
  for (int z = 0, i = 0; z < gn[2]; z++) for (int y = 0; y < gn[1]; y++) for (int x = 0; x < gn[0]; x++, i++) { V p{glo[0] + x + .5f, glo[1] + y + .5f, glo[2] + z + .5f}; float* g = &grid[(size_t)i * K.size()]; float s = 0; for (size_t k = 0; k < K.size(); k++) { V d = K[k].c - p; float d2 = dot(d, d); s += K[k].p * (1 / std::max(d2, .6f) + .0002f); g[k] = s; } for (size_t k = 0; k < K.size(); k++) g[k] /= s; }
  fprintf(stderr, "%zu triangles, %zu lamps in %zu clusters, %d charts, %d points\n", T.size(), L.size(), K.size(), nc, nv);
  struct Job { int kind, a, b; }; std::vector<Job> J; for (int i = 0; i < nc; i++) { int h = cd[i * 16 + 15]; for (int y = 0; y < h; y++) J.push_back({0, i, y}); } for (int i = 0; i < nv; i += 64) J.push_back({1, i, std::min(nv, i + 64)});
  std::vector<float> img((size_t)A * A * 4, 0), vo(nv * 4, 0); std::atomic<int> next{0}; std::vector<std::thread> th; int nth = c > 4 ? atoi(v[4]) : 6;
  for (int k = 0; k < nth; k++) th.emplace_back([&, k] { Rng r{(uint64_t)k * 7919 + 88172645463325252ull}; for (;;) { int i = next++; if (i >= (int)J.size()) break; Job j = J[i]; if (j.kind == 0) { float* q = &cd[j.a * 16]; V o{q[0], q[1], q[2]}, u{q[3], q[4], q[5]}, w{q[6], q[7], q[8]}, n{q[9], q[10], q[11]}; int X = q[12], Y = q[13], W = q[14], Hh = q[15]; for (int x = 0; x < W; x++) { float bad; V p = o + u * ((x + .5f) / W) + w * ((j.b + .5f) / Hh); V e = gather(p, n, spp, r, bad); float* d = &img[((size_t)(Y + j.b) * A + X + x) * 4]; d[0] = e.x; d[1] = e.y; d[2] = e.z; d[3] = bad > .25f ? 0 : 1; } } else for (int a = j.a; a < j.b; a++) { float* q = &vd[a * 6]; float bad; V e = gather({q[0], q[1], q[2]}, {q[3], q[4], q[5]}, spp, r, bad); vo[a * 4] = e.x; vo[a * 4 + 1] = e.y; vo[a * 4 + 2] = e.z; vo[a * 4 + 3] = bad > .5f ? 0 : 1; } } });
  for (auto& t : th) t.join(); f = fopen(v[2], "wb"); fwrite(img.data(), 4, img.size(), f); fwrite(vo.data(), 4, vo.size(), f); fclose(f); }

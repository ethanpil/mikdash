// The tracer's shaders. One light path a pixel a pass: `FIRST` lights the surface the live materials drew (tracer.js,
// snapshot.js) and sends the path on; `NEXT` follows it one step through the triangles and lights what it meets; `ADD`
// lays the finished path into the running sum, seen through the air; `LIGHT` and `SMOOTH` take the grain
// off the mean and `SHOW` hands it to the live post chain; `METER` measures a picture inside a room (tracer.js adapt).
// The work of one draw call is one pixel tile × one step, so a slow GPU never holds a single long command.
import { ShaderChunk } from 'three';
import { NODE_W, TRI_ROW, STACK } from './bvh.js';

export const MAX_FIRES = 48;
const LEAST = '0.04';                // the least a surface sends back: keeps light / colour finite on black

export const QUAD_VS = 'in vec3 position; void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const HEAD = `
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube;
#define PI 3.14159265359
`;

const COMMON = `
uniform sampler2D tNodes;            // the tree (bvh.js)
uniform sampler2D tTris;
uniform samplerCube tSky;            // the sky's light without its discs (scene units)
uniform vec3 uGround;                // what a ray meets that falls past the snapshot's edge
uniform vec3 uKeyDir;                // toward the Sun or the Moon
uniform vec3 uKey;                   // its light on a surface facing it (scene units)
uniform float uKeyCos;               // 1 - cos of its disc's half width
uniform int uFires;                  // fires (the first uNear in the eye's room): xyz from the camera, w flame radius; rgb candela x scene units
uniform int uNear;
uniform vec4 uFireP[ ${MAX_FIRES} ];
uniform vec3 uFireC[ ${MAX_FIRES} ];
uniform int uPass;                   // sample number
uniform int uStep;                   // the path's step
uniform ivec2 uTile;                 // the tile's first pixel
uniform float uClamp;                // the most one bounce may add (tames the odd bright speck)

uvec4 seed;
void seedAt( ivec2 px ) { seed = uvec4( px, uPass, uStep ); }
uvec4 pcg4() {
  seed = seed * 1664525u + 1013904223u;
  seed.x += seed.y * seed.w; seed.y += seed.z * seed.x; seed.z += seed.x * seed.y; seed.w += seed.y * seed.z;
  seed ^= seed >> 16u;
  seed.x += seed.y * seed.w; seed.y += seed.z * seed.x; seed.z += seed.x * seed.y; seed.w += seed.y * seed.z;
  return seed;
}
vec4 rnd4() { return vec4( pcg4() >> 8u ) / 16777216.0; }
// the first step's samples fill the square evenly from pass to pass (a rank-1 lattice, shifted per pixel): less grain
vec2 even2( ivec2 px, uint k ) {
  uvec4 keep = seed;
  seed = uvec4( px, k, 7919u );
  vec2 o = rnd4().xy;
  seed = keep;
  return fract( o + float( uPass ) * vec2( 0.7548776662466927, 0.5698402909980532 ) );
}

struct Surf { vec3 p, n, g, c; float r, m, ao; };   // place, shading normal, face normal, colour, roughness, metal, occlusion

void basis( vec3 n, out vec3 t, out vec3 b ) {
  float s = n.z >= 0.0 ? 1.0 : -1.0, a = -1.0 / ( s + n.z ), k = n.x * n.y * a;
  t = vec3( 1.0 + s * n.x * n.x * a, s * k, - s * n.x ); b = vec3( k, s + n.y * n.y * a, - n.y );
}

bool hitBox( vec3 o, vec3 inv, vec3 lo, vec3 hi, float far, out float t ) {
  vec3 a = ( lo - o ) * inv, b = ( hi - o ) * inv, n = min( a, b ), f = max( a, b );
  t = max( max( n.x, n.y ), max( n.z, 0.0 ) );
  return t <= min( min( f.x, f.y ), min( f.z, far ) ) * 1.0000004;
}

ivec2 nodeAt( int i ) { int k = i * 2; return ivec2( k % ${NODE_W}, k / ${NODE_W} ); }

// nearest triangle along the ray (any: the first found is enough), -1 none. Opacity below 1 lets that share of rays pass.
int trace( vec3 o, vec3 d, float far, bool any, out float tHit, out vec3 nHit ) {
  vec3 inv = 1.0 / mix( d, vec3( 1e-12 ), lessThan( abs( d ), vec3( 1e-12 ) ) );
  int stack[ ${STACK} ];
  int sp = 0, node = 0, best = -1;
  tHit = far;
  nHit = vec3( 0.0, 1.0, 0.0 );
  float luck = float( seed.x >> 8u ) / 16777216.0;
  for ( int guard = 0; guard < 4096; guard ++ ) {
    ivec2 at = nodeAt( node );
    float a = texelFetch( tNodes, at, 0 ).w, b = texelFetch( tNodes, at + ivec2( 1, 0 ), 0 ).w;
    int next = -1;
    if ( b > 0.5 ) {
      int i0 = int( a ), i1 = i0 + int( b );
      for ( int i = i0; i < i1; i ++ ) {
        ivec2 q = ivec2( ( i % ${TRI_ROW} ) * 3, i / ${TRI_ROW} );
        vec3 v0 = texelFetch( tTris, q, 0 ).xyz;
        vec4 v1 = texelFetch( tTris, q + ivec2( 1, 0 ), 0 );
        vec3 e1 = v1.xyz - v0, e2 = texelFetch( tTris, q + ivec2( 2, 0 ), 0 ).xyz - v0;
        vec3 n = cross( e1, e2 );
        float det = - dot( d, n );
        if ( det == 0.0 ) continue;
        float k = 1.0 / det;
        vec3 ao = o - v0, da = cross( ao, d );
        float u = dot( e2, da ) * k, v = - dot( e1, da ) * k, t = dot( ao, n ) * k;
        if ( u < -1e-5 || v < -1e-5 || u + v > 1.00001 || t <= 0.0 || t >= tHit ) continue;
        float cover = floor( v1.w / 4096.0 );
        if ( cover < 62.5 && fract( luck + float( i ) * 0.61803398875 ) * 63.0 >= cover ) continue;
        tHit = t; best = i; nHit = det > 0.0 ? n : - n;
        if ( any ) return best;
      }
    } else {
      int l = node + 1, r = int( a );
      ivec2 al = nodeAt( l ), ar = nodeAt( r );
      float tl, tr;
      bool hl = hitBox( o, inv, texelFetch( tNodes, al, 0 ).xyz, texelFetch( tNodes, al + ivec2( 1, 0 ), 0 ).xyz, tHit, tl );
      bool hr = hitBox( o, inv, texelFetch( tNodes, ar, 0 ).xyz, texelFetch( tNodes, ar + ivec2( 1, 0 ), 0 ).xyz, tHit, tr );
      if ( hl && hr ) {
        bool leftFirst = tl <= tr;
        next = leftFirst ? l : r;
        if ( sp < ${STACK} ) stack[ sp ++ ] = leftFirst ? r : l;
      } else next = hl ? l : hr ? r : -1;
    }
    if ( next < 0 ) {
      if ( sp == 0 ) break;
      next = stack[ -- sp ];
    }
    node = next;
  }
  return best;
}

// ------------------------------------------------------------------ the surface: Lambert under a GGX coat, or metal
vec3 schlick( vec3 f0, float c ) { return f0 + ( 1.0 - f0 ) * pow( clamp( 1.0 - c, 0.0, 1.0 ), 5.0 ); }
float lambda( float c, float a2 ) { return sqrt( a2 + ( 1.0 - a2 ) * c * c ); }
// the light a rough coat passes from facet to facet before letting it go, which one bounce off one facet loses: a fit (mean
// error 0.02) to this BRDF's own loss, integrated by dev/ess.py; the live materials count the same light by three's table
vec3 between( vec3 f0, float nv, float r ) {
  float a = r * r;
  vec3 p = vec3( 1.0, nv, nv * nv );
  float loss = a * ( dot( p, vec3( 0.789, -0.287, -0.618 ) ) + a * ( dot( p, vec3( -1.789, 4.874, -1.081 ) ) + a * dot( p, vec3( 1.138, -3.481, 1.129 ) ) ) );
  loss = clamp( loss, 0.0, 0.7 );
  return 1.0 + f0 * ( loss / ( 1.0 - loss ) );
}
vec3 f0Of( Surf s ) { return mix( vec3( 0.04 ), s.c, s.m ); }
// reflected light for light from l, times the cosine; width: how far the source spreads the highlight
vec3 brdf( Surf s, vec3 v, vec3 l, float width ) {
  float nl = dot( s.n, l ), nv = max( dot( s.n, v ), 1e-3 );
  if ( nl <= 0.0 || dot( s.g, l ) <= 0.0 ) return vec3( 0.0 );
  vec3 h = normalize( v + l ), f0 = f0Of( s );
  float a = max( s.r * s.r, 2e-3 ), aw = min( a + width, 1.0 );
  float a2 = aw * aw, nh = clamp( dot( s.n, h ), 0.0, 1.0 ), k = nh * nh * ( a2 - 1.0 ) + 1.0;
  float D = a2 / ( PI * k * k ) * ( a * a ) / a2;
  float V = 0.5 / max( nl * lambda( nv, a * a ) + nv * lambda( nl, a * a ), 1e-6 );
  vec3 F = schlick( f0, dot( v, h ) );
  return ( ( 1.0 - F ) * ( 1.0 - s.m ) * s.c / PI + F * ( D * V ) * between( f0, nv, s.r ) ) * nl;
}

vec3 cone( vec3 dir, float oneMinusCos, vec2 u ) {
  vec3 t, b; basis( dir, t, b );
  float x = u.x * oneMinusCos, c = 1.0 - x, s = sqrt( x * ( 2.0 - x ) ), f = 6.2831853 * u.y;
  return normalize( t * ( s * cos( f ) ) + b * ( s * sin( f ) ) + dir * c );
}

float lift( vec3 p ) { return 6e-4 + 2.5e-5 * length( p ); }  // off the surface: float and raster error, growing with distance

// the light that reaches s straight from the Sun (or Moon) and from two fires: one of those in the eye's own room (or, out
// of doors, in the open) and one of the rest, each chosen by what it could give if nothing stood in the way. Together, the
// great fire on the altar would be chosen nearly always, also where walls hide it, and the lamps at hand hardly ever.
vec3 direct( Surf s, vec3 v, vec4 kf, vec4 u, vec4 w ) {
  vec3 sum = vec3( 0.0 ), o = s.p + s.g * lift( s.p );
  float t; vec3 n;
  if ( uKey != vec3( 0.0 ) ) {
    vec3 d = cone( uKeyDir, uKeyCos, kf.xy ), gain = uKey * brdf( s, v, d, 0.0 );
    if ( max( gain.r, max( gain.g, gain.b ) ) > 0.0 && trace( o, d, 1e6, true, t, n ) < 0 ) sum += gain;
  }
  for ( int group = 0; group < 2; group ++ ) {
    int a = group == 0 ? 0 : uNear, b = group == 0 ? uNear : uFires, pick = -1;
    float total = 0.0, share = 0.0, r = group == 0 ? u.x : w.x;
    for ( int i = a; i < b; i ++ ) {
      vec3 q = uFireP[ i ].xyz - s.p;
      float d2 = dot( q, q ), rad = uFireP[ i ].w;
      if ( dot( q, s.n ) < - rad ) continue;
      float k = max( uFireC[ i ].r, max( uFireC[ i ].g, uFireC[ i ].b ) ) / max( d2, rad * rad );
      total += k;
      float take = k / total;
      if ( r < take ) { pick = i; share = k; r /= take; } else r = ( r - take ) / max( 1.0 - take, 1e-6 );
    }
    if ( pick < 0 ) continue;
    // a point in the flame's round body
    vec4 f = uFireP[ pick ];
    vec3 x = group == 0 ? vec3( kf.zw, u.y ) : w.yzw;
    float z = x.x * 2.0 - 1.0, k = 6.2831853 * x.y, rr = f.w * pow( x.z, 0.3333 );
    vec3 q = f.xyz + rr * vec3( sqrt( max( 0.0, 1.0 - z * z ) ) * vec2( cos( k ), sin( k ) ), z ).xzy - o;
    float len = max( length( q ), 1e-3 );
    vec3 d = q / len;
    vec3 gain = uFireC[ pick ] / max( len * len, f.w * f.w ) * brdf( s, v, d, 0.5 * f.w / max( len, 0.05 ) ) * ( total / share );
    // what stands in the flame itself (its wick, its logs) does not shade it
    if ( max( gain.r, max( gain.g, gain.b ) ) > 0.0 && trace( o, d, max( len - f.w, 0.0 ), true, t, n ) < 0 ) sum += gain;
  }
  return sum;
}
vec3 capped( vec3 L ) { float y = max( L.r, max( L.g, L.b ) ); return y > uClamp ? L * ( uClamp / y ) : L; }

// where the path goes next: off the coat (facets seen from v: Heitz 2018) or out of the body (cosine); k: what it keeps
vec3 onward( Surf s, vec3 v, vec2 u, float pick, out vec3 k ) {
  vec3 t, b; basis( s.n, t, b );
  vec3 f0 = f0Of( s );
  float nv = max( dot( s.n, v ), 1e-3 );
  vec3 F0 = schlick( f0, nv );
  float ys = max( F0.r, max( F0.g, F0.b ) ), yd = ( 1.0 - s.m ) * max( s.c.r, max( s.c.g, s.c.b ) );
  float ps = clamp( ys / max( ys + yd, 1e-4 ), 0.1, 1.0 );
  if ( yd < 1e-3 ) ps = 1.0;
  float a = max( s.r * s.r, 2e-3 );
  float f = 6.2831853 * u.y, r = sqrt( u.x );
  vec3 l;
  if ( pick < ps ) {
    vec3 ve = vec3( dot( v, t ), dot( v, b ), nv );
    vec3 vh = normalize( vec3( a * ve.xy, ve.z ) );
    vec3 T1 = dot( vh.xy, vh.xy ) > 1e-9 ? vec3( - vh.y, vh.x, 0.0 ) / length( vh.xy ) : vec3( 1.0, 0.0, 0.0 );
    vec3 T2 = cross( vh, T1 );
    float p1 = r * cos( f ), p2 = r * sin( f ), q = 0.5 * ( 1.0 + vh.z );
    p2 = ( 1.0 - q ) * sqrt( max( 0.0, 1.0 - p1 * p1 ) ) + q * p2;
    vec3 nh = p1 * T1 + p2 * T2 + sqrt( max( 0.0, 1.0 - p1 * p1 - p2 * p2 ) ) * vh;
    vec3 h = normalize( vec3( a * nh.xy, max( 1e-6, nh.z ) ) );
    h = t * h.x + b * h.y + s.n * h.z;
    l = reflect( - v, h );
    float nl = dot( s.n, l );
    if ( nl <= 0.0 || dot( s.g, l ) <= 0.0 ) { k = vec3( 0.0 ); return l; }
    float a2 = a * a;
    float g = 2.0 * nl * ( nv + lambda( nv, a2 ) ) / max( nl * lambda( nv, a2 ) + nv * lambda( nl, a2 ), 1e-6 ) * 0.5;   // G2 / G1
    k = schlick( f0, max( dot( v, h ), 0.0 ) ) * min( g, 1.0 ) * between( f0, nv, s.r ) / ps;
    return l;
  }
  l = normalize( t * ( r * cos( f ) ) + b * ( r * sin( f ) ) + s.n * sqrt( max( 0.0, 1.0 - u.x ) ) );
  k = dot( s.g, l ) > 0.0 ? ( 1.0 - F0 ) * ( 1.0 - s.m ) * s.c * s.ao / ( 1.0 - ps ) : vec3( 0.0 );
  return l;
}
`;

const STATE_OUT = `
layout(location = 0) out vec4 o0;   // the path: from (from the camera), 1 still going
layout(location = 1) out vec4 o1;   // its direction
layout(location = 2) out vec4 o2;   // what it still carries
layout(location = 3) out vec4 o3;   // light gathered
`;

const UNOCT = `
vec3 unOct( float w ) {
  w -= 1.0;
  vec2 e = vec2( floor( w / 4096.0 ), mod( w, 4096.0 ) ) / 4094.0 * 2.0 - 1.0;
  vec3 n = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) );
  if ( n.z < 0.0 ) n.xy = ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0 );
  return normalize( n );
}
`;

export const FIRST_FS = `${HEAD}${COMMON}${STATE_OUT}${UNOCT}
uniform sampler2D tG0; uniform sampler2D tG1; uniform sampler2D tG2; uniform sampler2D tG3;
void main() {
  ivec2 px = ivec2( gl_FragCoord.xy ) + uTile;
  vec4 a = texelFetch( tG0, px, 0 );
  o0 = o1 = o2 = o3 = vec4( 0.0 );
  if ( a.w < 0.5 ) return;
  seedAt( px );
  vec4 b = texelFetch( tG1, px, 0 ), c = texelFetch( tG2, px, 0 ), e = texelFetch( tG3, px, 0 );
  vec3 v = - normalize( a.xyz );
  Surf s = Surf( a.xyz, normalize( c.xyz ), unOct( a.w ), b.rgb, c.w, b.a, e.a );
  // a normal map may turn a face away from the eye: bring it back to grazing
  float nv = dot( s.n, v );
  if ( nv < 0.02 ) s.n = normalize( s.n + ( 0.02 - nv ) * v );
  vec4 kf = vec4( even2( px, 1u ), even2( px, 2u ) ), u = rnd4();
  vec3 L = min( e.rgb, vec3( 6.0e4 ) ) + capped( direct( s, v, kf, u, rnd4() ) );
  vec3 k, l = onward( s, v, even2( px, 3u ), u.z, k );
  o0 = vec4( s.p + s.g * lift( s.p ), max( k.r, max( k.g, k.b ) ) > 0.0 ? 1.0 : 0.0 );
  o1 = vec4( l, 0.0 );
  o2 = vec4( k, 0.0 );
  o3 = vec4( L, 1.0 );
}`;

export const NEXT_FS = `${HEAD}${COMMON}${STATE_OUT}
uniform sampler2D tS0; uniform sampler2D tS1; uniform sampler2D tS2; uniform sampler2D tS3;
uniform bool uLast;
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy );
  o0 = texelFetch( tS0, at, 0 ); o1 = texelFetch( tS1, at, 0 ); o2 = texelFetch( tS2, at, 0 ); o3 = texelFetch( tS3, at, 0 );
  if ( o0.w < 0.5 ) return;
  seedAt( at + uTile );
  vec4 u = rnd4(), w = rnd4(), x = rnd4();
  vec3 d = o1.xyz, ng;
  float t;
  int i = trace( o0.xyz, d, 1e7, false, t, ng );
  vec3 L;
  if ( i < 0 ) {
    L = d.y > -0.01 ? textureLod( tSky, d, 0.0 ).rgb : uGround;
    o0.w = 0.0;
  } else {
    ivec2 q = ivec2( ( i % ${TRI_ROW} ) * 3, i / ${TRI_ROW} );
    float col = texelFetch( tTris, q, 0 ).w, srf = texelFetch( tTris, q + ivec2( 1, 0 ), 0 ).w;
    vec3 c = vec3( floor( col / 65536.0 ), floor( mod( col, 65536.0 ) / 256.0 ), mod( col, 256.0 ) ) / 255.0;
    vec3 n = normalize( ng ), v = - d;
    Surf s = Surf( o0.xyz + d * t, n, n, c * c, mod( srf, 64.0 ) / 63.0, floor( mod( srf, 4096.0 ) / 64.0 ) / 63.0, 1.0 );
    L = direct( s, v, u, w, rnd4() );
    vec3 k, l = onward( s, v, x.xy, x.z, k );
    o0 = vec4( s.p + s.g * lift( s.p ), uLast || max( k.r, max( k.g, k.b ) ) <= 0.0 ? 0.0 : 1.0 );
    o1 = vec4( l, 0.0 );
    L *= o2.rgb;
    o2.rgb *= k;
    // a path that carries little goes on now and then, for the share it is worth
    float keep = clamp( 4.0 * max( o2.r, max( o2.g, o2.b ) ), 0.05, 1.0 );
    if ( x.w >= keep ) o0.w = 0.0; else o2.rgb /= keep;
    o3.rgb += capped( L );
    return;
  }
  L *= o2.rgb;
  o3.rgb += capped( L );
}`;

/** env's own aerial perspective (its fog chunk: the uniforms are uploaded by env into every program that names them) */
const AIR = () => (ShaderChunk.fog_pars_fragment.includes('mkApplyFog')
  ? `#define USE_FOG\n#define FOG_EXP2\n${ShaderChunk.fog_pars_fragment.replace('varying float vFogDepth;', '').replace('varying vec3 vFogOffset;', 'vec3 vFogOffset;')}`
  : 'vec3 vFogOffset; vec3 mkApplyFog( vec3 c ) { return c; }');

export const addFS = () => `${HEAD}
uniform vec3 cameraPosition;
uniform sampler2D tSum; uniform sampler2D tSum1; uniform sampler2D tG0; uniform sampler2D tG1; uniform sampler2D tS3; uniform ivec2 uTile;
uniform vec4 uRoomLo; uniform vec3 uRoomHi; // the eye's room, from the camera; w: how much of the sky it sees (1: no room)
layout(location = 0) out vec4 o0;   // light, 1 a pass that met a surface
layout(location = 1) out vec4 o1;   // the surface's colour, (light / colour)^2: the grain's measure
${AIR()}
void main() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  o0 = texelFetch( tSum, px, 0 ); o1 = texelFetch( tSum1, px, 0 );
  vec4 a = texelFetch( tG0, px, 0 );
  if ( a.w < 0.5 ) return;
  vFogOffset = a.xyz;
  vec3 c = mkApplyFog( texelFetch( tS3, px - uTile, 0 ).rgb ), k = texelFetch( tG1, px, 0 ).rgb;
  // the air within one room is lit by the sky its openings show (as env/fog.js has it): in full it lay as a blue veil on
  // dim rooms, which are brightened afterwards
  if ( all( greaterThan( a.xyz, uRoomLo.xyz ) ) && all( lessThan( a.xyz, uRoomHi ) ) ) c = max( c - mkApplyFog( vec3( 0.0 ) ) * ( 1.0 - uRoomLo.w ), vec3( 0.0 ) );
  if ( ! ( dot( abs( c ), vec3( 1.0 ) ) < 1e9 ) ) c = vec3( 0.0 );    // (also true of what is not a number)
  float y = dot( c / ( k + ${LEAST} ), vec3( 0.2126, 0.7152, 0.0722 ) );
  o0 += vec4( c, 1.0 );
  o1 += vec4( k, y * y );
}`;

// The grain left at few passes is smoothed on the light alone, not on the stones' colours (light / colour), between pixels
// of one surface and only as far as each pixel's own scatter from pass to pass says it is grain (an a-trous filter guided
// by variance: Dammertz 2010, Schied 2017). As the passes add up the scatter falls to nothing and so does the smoothing.
export const LIGHT_FS = `${HEAD}
uniform sampler2D tSum; uniform sampler2D tSum1;
out vec4 o;                         // light / colour, its standard error
const vec3 Y = vec3( 0.2126, 0.7152, 0.0722 );
void main() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  vec4 s = texelFetch( tSum, px, 0 ), k = texelFetch( tSum1, px, 0 );
  o = vec4( 0.0 );
  if ( s.a < 0.5 ) return;
  // the scatter, over the 3 x 3 neighbours: a pixel's own is itself a guess while the passes are few
  float v = 0.0, w = 0.0;
  for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) {
    vec4 a = texelFetch( tSum, px + ivec2( i, j ), 0 ), b = texelFetch( tSum1, px + ivec2( i, j ), 0 );
    if ( a.a < 0.5 ) continue;
    float m = dot( a.rgb / ( b.rgb + ${LEAST} * a.a ), Y );
    v += max( b.a / a.a - m * m, 0.0 ); w += 1.0;
  }
  o = min( vec4( s.rgb / ( k.rgb + ${LEAST} * s.a ), sqrt( v / ( w * s.a ) ) ), vec4( 6.0e4 ) );
}`;

export const SMOOTH_FS = `${HEAD}${UNOCT}
uniform sampler2D tL; uniform sampler2D tG0; uniform sampler2D tG2; uniform sampler2D tG3; uniform int uReach;
out vec4 o;
const vec3 Y = vec3( 0.2126, 0.7152, 0.0722 );
void main() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  vec4 c = texelFetch( tL, px, 0 ), g = texelFetch( tG0, px, 0 );
  o = c;
  if ( g.w < 0.5 || c.a <= 0.0 ) return;
  vec3 n = unOct( g.w ), m = texelFetch( tG2, px, 0 ).xyz;
  float ao = texelFetch( tG3, px, 0 ).a;
  float y = dot( c.rgb, Y ), dist = length( g.xyz ), v = c.a * c.a * 0.140625, W = 0.140625;
  vec3 L = c.rgb * W;
  float k[ 3 ] = float[ 3 ]( 0.375, 0.25, 0.0625 );
  v *= 0.140625;
  for ( int j = -2; j <= 2; j ++ ) for ( int i = -2; i <= 2; i ++ ) {
    if ( i == 0 && j == 0 ) continue;
    ivec2 q = px + ivec2( i, j ) * uReach;
    vec4 a = texelFetch( tG0, q, 0 );
    if ( a.w < 0.5 ) continue;
    vec4 b = texelFetch( tL, q, 0 );
    float off = abs( dot( a.xyz - g.xyz, n ) ) / ( 0.0015 * dist + 0.004 );
    float turn = max( dot( n, unOct( a.w ) ), 0.0 ), bump = max( dot( m, texelFetch( tG2, q, 0 ).xyz ), 0.0 );
    turn *= turn; turn *= turn; turn *= turn; turn *= turn;
    bump *= bump; bump *= bump; bump *= bump; bump *= bump; bump *= bump;   // (carvings keep their relief: metal shows each turn)
    float w = k[ abs( i ) ] * k[ abs( j ) ] * exp( - off - 16.0 * abs( texelFetch( tG3, q, 0 ).a - ao ) ) * turn * bump     // (joints and cut lines)
      * exp( - abs( dot( b.rgb, Y ) - y ) / ( 3.0 * ( c.a + min( b.a, c.a ) ) + 1e-5 * y ) );    // (an outlier's own scatter is no pass)
    if ( ! ( w > 0.0 ) ) continue;
    L += b.rgb * w; v += b.a * b.a * w * w; W += w;
  }
  o = vec4( L / W, sqrt( v ) / W );
}`;

export const SHOW_FS = `${HEAD}
uniform sampler2D tSum; uniform sampler2D tSum1; uniform sampler2D tL; uniform sampler2D tG0; uniform float uCount; uniform vec3 uForward; uniform vec2 uNF; uniform vec3 uGain;
out vec4 o;
void main() {
  ivec2 px = ivec2( gl_FragCoord.xy );
  float n = texelFetch( tSum, px, 0 ).a;
  vec4 a = texelFetch( tG0, px, 0 );
  if ( n < 0.5 ) discard;
  vec3 c = texelFetch( tL, px, 0 ).rgb * ( texelFetch( tSum1, px, 0 ).rgb / n + ${LEAST} ) * uGain;
  o = vec4( min( c, vec3( 6.0e4 ) ), 1.0 ) * ( n / uCount );
  // the depth of the pass drawn last: flames and smoke meet the walls by it
  float z = max( dot( a.xyz, uForward ), uNF.x );
  gl_FragDepth = a.w < 0.5 ? 1.0 : clamp( ( uNF.y / ( uNF.y - uNF.x ) ) * ( 1.0 - uNF.x / z ), 0.0, 1.0 );
}`;

// a small map of an image's surfaces (not the sky): rgb the mean colour, a the mean root of the brightness; -1 where none
export const METER_FS = `${HEAD}
uniform sampler2D tImage; uniform sampler2D tG0; uniform vec2 uCells;
out vec4 o;
void main() {
  vec2 size = vec2( textureSize( tG0, 0 ) );
  vec4 sum = vec4( 0.0 );
  float n = 0.0;
  for ( int i = 0; i < 64; i ++ ) {
    ivec2 px = ivec2( ( floor( gl_FragCoord.xy ) + ( vec2( i % 8, i / 8 ) + 0.5 ) / 8.0 ) / uCells * size );
    if ( texelFetch( tG0, px, 0 ).w < 0.5 ) continue;
    vec3 c = max( texelFetch( tImage, px, 0 ).rgb, vec3( 0.0 ) );
    sum += vec4( c, sqrt( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
    n += 1.0;
  }
  o = n > 0.0 ? sum / n : vec4( 0.0, 0.0, 0.0, -1.0 );
}`;

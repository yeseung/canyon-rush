/* 셰이더 소스 모음. 재질은 각 모듈이 만들고, 여기에는 GLSL만 둔다. */
const Shaders = (() => {
    // 조명·안개·하늘: 지형과 물 프래그먼트 셰이더가 함께 쓴다
    const COMMON = /* glsl */ `
    uniform float uTime, uFogD, uExit;
    uniform vec3 uFog, uSun, uCam;
    uniform sampler2D uNoise;

    float sunS(float s) {
      float dk = smoothstep(1000., 1120., s)*(1.-smoothstep(1880., 2010., s));
      return smoothstep(.05, .75, sin(s*.021+1.)*.6+sin(s*.0083+2.)*.5)*(1.-.8*dk);
    }

    float dark(float s) {
      return smoothstep(1000., 1120., s)*(1.-smoothstep(1880., 2010., s));
    }

    vec3 fogIt(vec3 c, vec3 wp, float s) {
      float d = distance(wp, uCam);
      float f = 1.-exp(-pow(d*uFogD, 1.35));
      vec3 fc = uFog*(1.+1.0*sunS(s)*(1.-uExit));
      fc = mix(fc, vec3(.80, .52, .32)*.55, smoothstep(2700., 3000., s)*.75);
      return mix(c, fc, f);
    }

    vec3 skyCol(vec3 d) {
      float y = max(d.y, 0.);
      vec3 c = mix(vec3(1.25, .78, .45), vec3(.42, .68, .92), smoothstep(0., .42, y));
      c = mix(c, vec3(.75, 1.0, 1.1), smoothstep(.35, .9, y));
      float s = max(dot(d, uSun), 0.);
      c += vec3(1.4, .75, .3)*pow(s, 10.)*.6+vec3(1.6, 1.0, .55)*pow(s, 90.)+vec3(9., 6.5, 4.)*smoothstep(.9988, .9994, s);
      vec2 q = d.xz/(y+.12);
      float cl = texture2D(uNoise, q*.05+uTime*.002).r;
      cl = smoothstep(.5, .72, cl+.12*texture2D(uNoise, q*.21).g);
      return mix(c, vec3(1.35, .98, .82), cl*.6*smoothstep(.0, .15, y));
    }
  `;

    return {
        // 협곡 벽·바위·아치·섬
        wall: {
            vertex: /* glsl */ `
      attribute float aS, aH;
      varying float vS, vH;
      varying vec3 vP, vN;

      void main() {
        vS = aS;
        vH = aH;
        vN = normal;
        vP = position;
        gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.);
      }
    `,
            fragment: /* glsl */ `${COMMON}

      varying float vS, vH;
      varying vec3 vP, vN;

      void main() {
        vec3 n = normalize(vN);
        float xt = step(abs(vS-2985.), .5);
        vec2 uv = abs(n.y)>.7?vP.xz:xt>.5?vec2(vP.x+vP.z*.6, vP.y):vec2(vS, vP.y);
        vec4 a = texture2D(uNoise, uv*.045), b = texture2D(uNoise, uv*.16), c = texture2D(uNoise, uv*.6);
        float hgt = a.r*.9+b.r*.55+b.b*.12+c.g*.2;
        vec3 dx = dFdx(vP), dy = dFdy(vP);
        float hx = dFdx(hgt), hy = dFdy(hgt);
        vec3 r1 = cross(dy, n), r2 = cross(n, dx);
        float det = dot(dx, r1);
        n = normalize(abs(det)*n-1.3*sign(det)*(hx*r1+hy*r2));
        float wet = 1.-smoothstep(.3, 4.5, vH+a.g*3.);
        vec3 rock = mix(vec3(.05, .055, .045), vec3(.60, .60, .46), smoothstep(.42, .66, a.r+c.g*.18-.06));
        rock *= .35+1.1*b.g*c.g*2.2;
        rock = mix(rock, vec3(.012, .017, .02), wet*.88);
        float ms = smoothstep(.42, .6, b.r*.5+a.g*.5+n.y*.35);
        vec3 moss = mix(vec3(.02, .05, .008), vec3(.16, .25, .03), c.g*b.g*2.2);
        rock = mix(rock, moss, ms*(1.-wet*.8)*.9);
        float up = smoothstep(-2., 40., vH), dk = dark(vS);
        vec3 L = mix(vec3(.10, .17, .16), vec3(.55, .85, .62), up*up)*(1.-.55*dk)*(.45+.55*max(n.y*.7+.4, 0.));
        float gob = smoothstep(.45, .68, texture2D(uNoise, vec2(vS, vP.y+vS*.4)*.021+uTime*.0015).r);
        float sn = sunS(vS)*gob*smoothstep(1., 14., vH);
        L += vec3(3.6, 3.4, 1.9)*sn*(1.-.6*smoothstep(2940., 2980., vS))*max(dot(n, normalize(vec3(.2, .8, .45)))*.7+.35, 0.);
        vec3 V = normalize(uCam-vP), R = reflect(-V, n);
        L += vec3(1., .6, .3)*smoothstep(2850., 3010., vS)*1.2;
        L *= 1.-.5*xt;
        vec3 col = rock*L+wet*vec3(.35, .6, .8)*pow(max(R.y, 0.), 5.)*.35*(1.-.5*dk);
        gl_FragColor = vec4(fogIt(col, vP, vS), 1.);
      }
    `,
        },
        // 잎과 덩굴 카드
        foliage: {
            vertex: /* glsl */ `
      attribute vec4 aD;
      uniform float uTime;
      varying vec2 vUv, vT;
      varying float vS, vH, vR;
      varying vec3 vP, vN;

      void main() {
        vT = vec2(mod(aD.x, 2.), floor(aD.x/2.))*.5;
        vUv = uv;
        vS = aD.y;
        vR = aD.z;
        vH = aD.w;
        vec4 p = instanceMatrix*vec4(position, 1.);
        float k = (1.-uv.y)*(aD.x>1.5?1.:.45);
        float ph = aD.z*40.+aD.y*.2;
        p.xyz += vec3(sin(uTime*1.3+ph), sin(uTime*1.9+ph)*.3, cos(uTime*1.1+ph))*k*.22;
        vP = p.xyz;
        vN = normalize(mat3(instanceMatrix)*normal);
        gl_Position = projectionMatrix*viewMatrix*p;
      }
    `,
            fragment: /* glsl */ `${COMMON}

      uniform sampler2D uLeaf;
      varying vec2 vUv, vT;
      varying float vS, vH, vR;
      varying vec3 vP, vN;

      void main() {
        vec2 u = clamp(vec2(vUv.x, 1.-vUv.y), .006, .994)*.5+vT;
        vec4 t = texture2D(uLeaf, u);
        vec2 dd = fwidth(u)*1024.;
        float mip = max(0., log2(max(dd.x, dd.y)));
        float a = t.a*(1.+mip*.3);
        if(a<.42)discard;
        vec3 c = t.rgb/max(t.a, .05);
        float lm = c.g;
        c = vec3(lm*lm*1.5)+c*.12;
        vec3 n = normalize(vN);
        if(!gl_FrontFacing)n = -n;
        vec3 tn = vR<.4?vec3(.34, .55, .22):vR<.62?vec3(.24, .47, .31):vR<.85?vec3(.47, .60, .20):vec3(.50, .52, .27);
        c *= tn*(.55+.9*fract(vR*17.));
        float up = smoothstep(0., 40., vH), dk = dark(vS);
        vec3 L = mix(vec3(.11, .19, .17), vec3(.75, 1.15, .72), up*up)*(1.-.55*dk);
        L *= .55+.45*(1.-vUv.y*.3)*(.6+.4*n.y);
        float gob = smoothstep(.43, .66, texture2D(uNoise, vec2(vS, vP.y+vS*.4)*.021+uTime*.0015).r);
        float sn = sunS(vS)*gob*smoothstep(1., 12., vH);
        vec3 V = normalize(uCam-vP);
        float tr = pow(max(dot(-V, normalize(vec3(.1, .9, -.5))), 0.), 2.);
        L += vec3(3.3, 3.6, 1.7)*sn*(1.-.72*smoothstep(2940., 2980., vS))*(.55+.6*max(n.y, 0.)+tr);
        L += vec3(1.1, .62, .28)*smoothstep(2820., 3010., vS);
        L *= .55+.9*texture2D(uNoise, vP.yz*.05).r;
        L *= 1.-.6*step(abs(vS-2985.), .5);
        gl_FragColor = vec4(fogIt(c*L, vP, vS), 1.);
      }
    `,
        },
        // 협곡의 강물
        river: {
            vertex: /* glsl */ `
      attribute vec2 aSL;
      attribute vec4 aE;
      uniform float uTime;
      uniform sampler2D uWake;
      varying vec2 vSL;
      varying vec4 vE;
      varying vec3 vP;
      varying float vWk;

      float wave(float s, float l, float t) {
        return .34*sin(s*.35-t*1.7+l*.2)+.2*sin(s*.83+l*.55-t*2.4)+.14*sin(l*.95-s*.5+t*1.8);
      }

      void main() {
        vSL = aSL;
        vE = aE;
        vec3 p = position;
        float w = texture2D(uWake, vec2(aSL.y/32.+.5, aSL.x/256.)).r;
        vWk = w;
        p.y += wave(aSL.x, aSL.y, uTime)*aE.y+min(w, 1.4)*.32;
        vP = p;
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }
    `,
            fragment: /* glsl */ `${COMMON}

      uniform sampler2D uWake;
      varying vec2 vSL;
      varying vec4 vE;
      varying vec3 vP;
      varying float vWk;

      float H(vec2 p) {
        return texture2D(uNoise, p*vec2(.10, .055)-vec2(0., uTime*.26)).r*1.4+texture2D(uNoise, p*vec2(.31, .2)-vec2(uTime*.03, uTime*.55)).g*.55;
      }

      void main() {
        vec2 q = vSL.yx;
        vec4 wk = texture2D(uWake, vec2(q.x/32.+.5, q.y/256.));
        float e = .12, h0 = H(q), hx = H(q+vec2(e, 0.))-h0, hy = H(q+vec2(0., e))-h0;
        vec2 f = vE.zw;
        vec3 F = vec3(f.x, 0., f.y), Rr = vec3(-f.y, 0., f.x);
        float rap = vE.y;
        float wx = (texture2D(uWake, vec2((q.x+.3)/32.+.5, q.y/256.)).r-wk.r);
        vec3 n = normalize(vec3(0., 1., 0.)-Rr*(hx*(1.6+rap)+wx*.6)-F*(hy*(1.6+rap)+.12*rap*cos(q.y*.35-uTime*1.7)));
        vec3 V = normalize(uCam-vP);
        float d = distance(uCam, vP);
        n = normalize(mix(n, vec3(0., 1., 0.), smoothstep(20., 160., d)*.6));
        float fr = .03+.97*pow(1.-max(dot(n, V), 0.), 4.2);
        vec3 R = reflect(-V, n);
        R.y = abs(R.y);
        float su = sunS(vSL.x), dk = dark(vSL.x);
        float gap = smoothstep(.38, .97, R.y+.14*texture2D(uNoise, R.xz*.4+vSL*.01).r);
        vec3 env = mix(vec3(.03, .075, .05)*(1.+2.5*su), vec3(.50, .82, 1.18)*1.15, gap)*(1.-.5*dk);
        float ex = smoothstep(2650., 3000., vSL.x);
        env = mix(env, skyCol(R)*.8, ex*smoothstep(-.35, .1, dot(R.xz, normalize(uSun.xz))));
        vec3 mud = mix(vec3(.11, .085, .055), vec3(.31, .235, .145), h0*.62)*(.62+.9*su)*(1.-.4*dk);
        mud = mix(mud, vec3(.05, .12, .20)*(1.-.4*dk), .25+.35*smoothstep(16., 2., d));
        vec3 c = mix(mud, env, clamp(fr*1.05+.17, 0., .92));
        float pat = texture2D(uNoise, q*vec2(.17, .12)-vec2(0., uTime*.34)).b*.55+texture2D(uNoise, q*vec2(.42, .33)-vec2(0., uTime*.72)).a*.45;
        float p2 = texture2D(uNoise, q*vec2(.9, .7)-vec2(0., uTime*.9)).g;
        pat = pat*.8+p2*.25;
        float edge = 1.-smoothstep(.1, 1.9, vE.x+h0*.8);
        float fm = edge*.5+smoothstep(.62, 1.35, rap)*.62+clamp(wk.r, 0., 1.6)*.78+.02+rap*.12;
        float foam = smoothstep(1.04-fm, 1.42-fm*.85, pat+.1);
        vec3 fc = mix(vec3(.24, .44, .74), vec3(.66, .86, 1.0), clamp(su*.75+ex, 0., 1.))*(.35+.9*p2)*(1.-.35*dk)*(.45+.85*pat*n.y);
        fc = mix(fc, vec3(1.35, 1.0, .72), ex*.5);
        c = mix(c, fc, foam*.93);
        c += vec3(.7, .9, 1.1)*pow(max(dot(n, normalize(V+vec3(.1, 1., -.25))), 0.), 160.)*(1.-foam)*(.5+su);
        vec3 fg = fogIt(c, vP, vSL.x);
        gl_FragColor = vec4(mix(fg, c*vec3(1.12, .98, .88), .5*(1.-ex)), 1.);
      }
    `,
        },
        // 나무 사이 빛줄기
        sunShaft: {
            vertex: /* glsl */ `
      varying vec2 vU;
      varying vec3 vP;

      void main() {
        vU = uv;
        vec4 p = modelMatrix*vec4(position, 1.);
        vP = p.xyz;
        gl_Position = projectionMatrix*viewMatrix*p;
      }
    `,
            fragment: /* glsl */ `${COMMON}

      varying vec2 vU;
      varying vec3 vP;

      void main() {
        float a = sin(vU.x*3.1416);
        a *= a*smoothstep(0., .35, vU.y)*(.4+.6*vU.y);
        a *= .4+texture2D(uNoise, vec2(vU.x*.5+vP.x*.01, uTime*.01)).r;
        float d = distance(vP, uCam);
        a *= smoothstep(4., 18., d)*smoothstep(170., 60., d);
        gl_FragColor = vec4(vec3(1., .98, .6)*a*.2, 1.);
      }
    `,
        },
        // 폭포 물줄기
        waterfall: {
            vertex: /* glsl */ `
      attribute float aS;
      varying float vS;
      varying vec2 vU;
      varying vec3 vP;

      void main() {
        vU = uv;
        vS = aS;
        vec4 p = modelMatrix*vec4(position, 1.);
        vP = p.xyz;
        gl_Position = projectionMatrix*viewMatrix*p;
      }
    `,
            fragment: /* glsl */ `${COMMON}

      varying float vS;
      varying vec2 vU;
      varying vec3 vP;

      void main() {
        float t = uTime;
        float a = texture2D(uNoise, vec2(vU.x*.9+vS*.13, vU.y*.7+t*.75)).r*.6+texture2D(uNoise, vec2(vU.x*2.7+vS, vU.y*1.1+t*1.25)).g*.55;
        float e = smoothstep(0., .25, vU.x)*smoothstep(1., .75, vU.x);
        float al = smoothstep(.38, .8, a*(.55+e*.6))*e;
        vec3 c = mix(vec3(.5, .72, .95), vec3(1.05), a)*(.45+.6*sunS(vS)+.3*vU.y);
        c = mix(c, vec3(1.3, 1., .72)*(.3+a*.6), smoothstep(2850., 3000., vS));
        gl_FragColor = vec4(fogIt(c, vP, vS), al*.92);
      }
    `,
        },
        // 하늘
        sky: {
            vertex: /* glsl */ `
      varying vec3 vD;

      void main() {
        vD = position;
        gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition, 1.);
      }
    `,
            fragment: /* glsl */ `${COMMON}

      varying vec3 vD;

      void main() {
        vec3 d = normalize(vD);
        vec3 c = skyCol(d);
        c = mix(c*mix(.55, 1.7, smoothstep(.15, .6, d.y)), c*.62, uExit);
        gl_FragColor = vec4(c, 1.);
      }
    `,
        },
        // 엔딩의 바다
        sea: {
            vertex: /* glsl */ `
      varying vec3 vP;

      void main() {
        vec4 p = modelMatrix*vec4(position, 1.);
        vP = p.xyz;
        gl_Position = projectionMatrix*viewMatrix*p;
      }
    `,
            fragment: /* glsl */ `${COMMON}

      uniform vec3 uEx;
      uniform sampler2D uWake;
      varying vec3 vP;

      float H(vec2 p) {
        return texture2D(uNoise, p*.021+uTime*.012).r*2.+texture2D(uNoise, p*.09-uTime*.022).r*.75+texture2D(uNoise, p*.33+uTime*.04).g*.2;
      }

      void main() {
        vec2 q = vP.xz;
        float d = distance(uCam, vP), e = .25+d*.004, h = H(q);
        vec3 n = normalize(vec3(-(H(q+vec2(e, 0.))-h)/e*.55, 1., -(H(q+vec2(0., e))-h)/e*.55));
        n = normalize(mix(n, vec3(0, 1, 0), smoothstep(30., 900., d)*.75));
        vec3 V = normalize(uCam-vP), R = reflect(-V, n);
        R.y = abs(R.y);
        float fr = .02+.98*pow(1.-max(dot(n, V), 0.), 5.);
        float r = distance(q, uEx.xz+vec2(0., -12.));
        vec3 body = mix(vec3(.02, .24, .25), vec3(.005, .07, .12), smoothstep(20., 260., r));
        vec3 c = mix(body, min(skyCol(R)*.62, vec3(4.)), fr);
        c += vec3(.05, .3, .25)*smoothstep(1.4, 2.2, h)*.5;
        float pt = texture2D(uNoise, q*.12-vec2(0., uTime*.02)).b*.6+texture2D(uNoise, q*.37+uTime*.03).a*.4;
        vec2 sl = vec2(uEx.z-vP.z+3000., vP.x-uEx.x);
        float wk = 0.;
        if(abs(sl.y)<16.&&sl.x<3260.)wk = texture2D(uWake, vec2(sl.y/32.+.5, sl.x/256.)).r;
        float fo = smoothstep(34., 4., r)*1.1+wk*.8+smoothstep(2.0, 2.5, h)*.3;
        c = mix(c, vec3(.95, .82, .72)*(.6+.4*pt), smoothstep(1.05-fo, 1.4-fo*.8, pt));
        float f = 1.-exp(-d*.0009);
        gl_FragColor = vec4(mix(c, vec3(1.25, .78, .45)*.6, f), 1.);
      }
    `,
        },
        // 무지개
        rainbow: {
            vertex: /* glsl */ `
      varying vec3 vP;

      void main() {
        vP = position;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
      }
    `,
            fragment: /* glsl */ `
      varying vec3 vP;

      void main() {
        float k = (length(vP.xy)-30.)/7.;
        vec3 c = clamp(abs(mod((1.-k)*4.6+vec3(0., 4., 2.), 6.)-3.)-1., 0., 1.);
        gl_FragColor = vec4(c*sin(k*3.1416)*.26*smoothstep(0., 14., vP.y), 1.);
      }
    `,
        },
        // 물보라 입자
        particle: {
            vertex: /* glsl */ `
      attribute vec4 aD;
      uniform float uPx;
      varying float vA, vR, vT, vD;

      void main() {
        vA = aD.y;
        vR = aD.z;
        vT = aD.w;
        vec4 p = viewMatrix*vec4(position, 1.);
        vD = -p.z;
        gl_Position = projectionMatrix*p;
        gl_PointSize = min(uPx*aD.x/max(-p.z, .25), uPx*.55);
        if(aD.y<=0.)gl_Position = vec4(2., 2., 2., 1.);
      }
    `,
            fragment: /* glsl */ `
      uniform sampler2D uTex;
      uniform vec3 uLit;
      varying float vA, vR, vT, vD;

      void main() {
        vec2 q = gl_PointCoord-.5;
        float c = cos(vR), s = sin(vR);
        q = mat2(c, -s, s, c)*q;
        if(max(abs(q.x), abs(q.y))>.49)discard;
        q += .5;
        float a = texture2D(uTex, vec2((q.x+(vT>.5?1.:0.))*.5, q.y)).a;
        a *= vA*smoothstep(.15, .9, vD);
        gl_FragColor = vec4(uLit*(vT>.5?1.25:.92)*(.85+.3*q.y), a);
      }
    `,
        },
        // 물살 지도에 찍는 점
        wake: {
            vertex: /* glsl */ `
      attribute vec4 a;
      varying float v;

      void main() {
        v = a.w;
        gl_Position = vec4(a.y/16., fract(a.x/256.)*2.-1., 0., 1.);
        gl_PointSize = a.z*8.;
      }
    `,
            fragment: /* glsl */ `
      varying float v;

      void main() {
        float r = length(gl_PointCoord-.5)*2.;
        gl_FragColor = vec4(v*smoothstep(1., .2, r), 0., 0., 1.);
      }
    `,
        },
        // 후처리 단계
        post: {
            vertex: /* glsl */ `
      varying vec2 v;

      void main() {
        v = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
            brightPass: /* glsl */ `varying vec2 v;

      uniform sampler2D t;
      uniform vec2 px;

      void main() {
        vec3 c = vec3(0.);
        for(int i = 0;i<4;i++) {
          vec2 o = vec2(i<2?-1.:1., mod(float(i), 2.)<.5?-1.:1.)*px;
          c += min(texture2D(t, v+o).rgb, vec3(6.));
        }
        c *= .25;
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c*smoothstep(.72, 1.5, l), 1.);
      }
    `,
            blur: /* glsl */ `varying vec2 v;

      uniform sampler2D t;
      uniform vec2 d;

      void main() {
        vec3 c = texture2D(t, v).rgb*.227;
        c += (texture2D(t, v+d*1.385).rgb+texture2D(t, v-d*1.385).rgb)*.316;
        c += (texture2D(t, v+d*3.23).rgb+texture2D(t, v-d*3.23).rgb)*.0703;
        gl_FragColor = vec4(c, 1.);
      }
    `,
            sunRays: /* glsl */ `varying vec2 v;

      uniform sampler2D t;
      uniform vec2 c;

      void main() {
        vec2 d = (c-v)/22.*.85;
        vec2 p = v+d*fract(sin(dot(v, vec2(12.9, 78.2)))*43758.5);
        vec3 a = vec3(0.);
        float w = 1.;
        for(int i = 0;i<20;i++) {
          a += texture2D(t, clamp(p, .002, .998)).rgb*w;
          w *= .93;
          p += d;
        }
        gl_FragColor = vec4(a/11., 1.);
      }
    `,
            composite: /* glsl */ `varying vec2 v;

      uniform sampler2D t, b1, b2, b3, ry, dp;
      uniform float bl, time, blur, wet, asp, flash, sat, hurt, barrel, fade, uw;
      uniform vec2 ctr;

      float h(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453);
      }

      vec2 drops(vec2 u, float n, float w, out float m) {
        vec2 p = u*vec2(asp, 1.)*n;
        vec2 out2 = normalize(u-vec2(.5, .55)+1e-4);
        float tt = time*.55;
        vec2 i = floor(p), o = vec2(0.);
        m = 0.;
        for(int a = -1;a<=1;a++)for(int b = -1;b<=1;b++) {
          vec2 c = i+vec2(float(a), float(b));
          float k = h(c+7.), ph = h(c+31.), cy = fract(tt*(.5+k)+ph), sd = floor(tt*(.5+k)+ph);
          vec2 e = vec2(h(c+sd*3.1), h(c+sd*5.3+9.));
          if(h(c+sd*1.7+3.)<w) {
            vec2 dd = p-c-.2-e*.6-out2*cy*cy*.9;
            float al = dot(dd, out2), r = (.10+.24*k*k)*(1.-cy*.6);
            dd -= out2*al*clamp(cy*.65, 0., .62);
            float l = length(dd)/r;
            float q = smoothstep(1., .55, l);
            if(q>m) {
              m = q;
              o = -dd/r*q;
            }
          }
        }
        return o;
      }

      float lin(float z) {
        return .06*2600./(2600.-z*(2600.-.06));
      }

      void main() {
        vec2 u = v-.5;
        float r2 = dot(u*vec2(min(asp, 1.), 1.), u*vec2(min(asp, 1.), 1.));
        u *= 1.+barrel*(r2-.25);
        u += .5;
        u += uw*.012*vec2(sin(u.y*24.+time*9.), cos(u.x*20.+time*8.));
        float m1 = 0., m2 = 0.;
        vec2 o = vec2(0.);
        if(wet>.01) {
          o = drops(u, 5., wet*.5, m1)*.055;
          o += drops(u+3., 13., wet*.42, m2)*.02;
        }
        u = clamp(u+o, .001, .999);
        float near = smoothstep(2.2, 6., lin(texture2D(dp, u).r));
        vec2 e = u-ctr;
        float ed = dot(e, e);
        float amt = blur*near*smoothstep(.015, .4, ed);
        vec3 c = vec3(0.);
        float j = h(v*913.+time);
        float ca = .0022+.004*blur;
        for(int i = 0;i<10;i++) {
          float k = (float(i)+j)/10.;
          vec2 p = u-e*amt*k*.075;
          c += vec3(texture2D(t, p+e*ca*ed*4.).r, texture2D(t, p).g, texture2D(t, p-e*ca*ed*4.).b);
        }
        c/=10.;
        c += bl*(texture2D(b1, u).rgb*.28+texture2D(b2, u).rgb*.30+texture2D(b3, u).rgb*.34+texture2D(ry, u).rgb*vec3(.42, .46, .34));
        c += (m1+m2)*vec3(.05, .08, .1)*.6;
        c = mix(c, vec3(.10, .24, .28)+c*.3, uw*.6);
        c *= 1.18;
        float L = dot(c, vec3(.3, .59, .11));
        c = mix(vec3(L), c, sat);
        c = mix(c*vec3(.84, .98, 1.24), c*vec3(1.05, 1.0, .96), smoothstep(.08, .8, L));
        c = (c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
        c = clamp(c, 0., 1.);
        c = pow(c, vec3(1./2.2));
        c = mix(c, c*c*(3.-2.*c), .28);
        vec2 q = v-.5;
        c *= 1.-dot(q, q)*.75;
        c = mix(c, vec3(.75, .05, .02), hurt*dot(q, q)*1.7);
        c = mix(c, vec3(.85, .95, 1.), flash);
        c += (h(v*777.+time)-.5)*.028;
        gl_FragColor = vec4(c*(1.-fade), 1.);
      }
    `,
        },
        // 물살 지도를 서서히 지우는 전체 화면 사각형
        fade: {
            vertex: /* glsl */ `void main() { gl_Position = vec4(position, 1.); }`,
            fragment: /* glsl */ `uniform float k; void main() { gl_FragColor = vec4(0., 0., 0., k); }`,
        },
    };
})();

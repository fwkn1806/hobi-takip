// Galaksinin çizim kodları (GLSL). Ortak değerler: tint/tint2 uzayın iki rengi, focus bir şarkı açıkken 1, energy genel parlaklık.
export const RINGS = 12; // Diskin bildiği yörünge sayısı; kullanılmayanlar sönük durur.
export const OUT = 26;
/** Gezegen düzleminin yarı eni, gezegenin yarıçapı cinsinden. Fazlası ışığa ve halkaya kalır. */
export const WIDE = 1.9;

const NOISE = `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+vec3(11.3,7.1,3.7);a*=.5;}return s;}
float grain(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}`;

/** Kapağı küreye sarar. q: -1..1, turn: dönüş, k: 0 düz, 1 tam küre. Arka yüzde kapak aynalanır, dikiş izi olmaz. */
const WRAP = `
vec2 wrap(vec2 q,float z,float turn,float k){
  vec2 sph=vec2(atan(q.x,max(z,.0001)),asin(clamp(q.y,-1.,1.)))/3.14159265;
  vec2 uv=mix(q*.485,sph,k)+.5;
  uv.x=mod(uv.x+turn/3.14159265,2.);
  if(uv.x>1.)uv.x=2.-uv.x;
  return uv;
}`;

const ON_SCREEN = 'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);';
/** Yumuşak yuvarlak nokta. */
const DOT = 'float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float k=exp(-r*r*4.5)-.011;';

/** Bulutsu: bir kez dokuya çizilir, sonra yalnızca rengi değişir. */
export const nebula = {
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `${NOISE}varying vec2 v;void main(){
    float a=v.x*6.2831853,b=(v.y-.5)*3.14159265;
    vec3 d=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
    vec3 w=vec3(fbm(d*2.1+4.),fbm(d*2.1+9.),fbm(d*2.1+17.));
    float c=fbm(d*2.6+w*2.4),e=fbm(d*3.4-w*2.9+31.),dust=fbm(d*7.+w*3.);
    gl_FragColor=vec4(smoothstep(.42,.86,c),smoothstep(.45,.88,e),dust,1.);
  }`,
};

export const sky = {
  vertexShader: `varying vec3 d;void main(){d=position;${ON_SCREEN}}`,
  fragmentShader: `${NOISE}uniform sampler2D map;uniform vec3 tint,tint2;uniform float focus;varying vec3 d;void main(){
    vec3 n=normalize(d);vec2 uv=vec2(atan(n.z,n.x)/6.2831853,asin(n.y)/3.14159265+.5);
    vec3 m=textureLod(map,uv,0.).rgb;
    vec3 deep=vec3(.012,.014,.024)+tint*.018;
    float shade=.35+.65*smoothstep(.25,.6,m.b);
    vec3 c=deep+tint*m.r*m.r*(.3+.5*focus)*shade+tint2*m.g*m.g*(.24+.42*focus)*shade+tint*.05*focus;
    c+=(grain(gl_FragCoord.xy)-.5)/170.;
    gl_FragColor=vec4(c,1.);
  }`,
};

// a: boy, parlaklık, titreşim evresi, renk seçimi
export const stars = {
  vertexShader: `attribute vec4 a;uniform float px,time;varying float o,w;void main(){
    o=a.y*(.72+.28*sin(time*(.4+a.w)+a.z));w=a.w;${ON_SCREEN}gl_PointSize=a.x*px;
  }`,
  fragmentShader: `uniform vec3 tint;varying float o,w;void main(){${DOT}
    gl_FragColor=vec4(mix(vec3(.86,.92,1.),mix(vec3(1.,.86,.7),tint,.35),step(.7,w)),k*o);
  }`,
};

/** Plağa benzeyen disk: yörüngelerin yerinde plak çizgileri. */
export const disc = {
  vertexShader: `varying vec2 p;void main(){p=position.xy;${ON_SCREEN}}`,
  fragmentShader: `${NOISE}uniform float radii[${RINGS}],lit[${RINGS}],time,energy,band0;uniform vec3 tint,tint2;varying vec2 p;
  float line(float r,float f,float s){float w=fwidth(r*f);return mix(noise(vec3(r*f,s,.5)),.5,smoothstep(.35,1.1,w));}
  void main(){
    float r=length(p),a=atan(p.y,p.x),fall=exp(-(r-2.)*.105);
    vec2 q=vec2(cos(a-log(r)*1.9+time*.02),sin(a-log(r)*1.9+time*.02));
    float cloud=smoothstep(.3,.78,fbm(vec3(q*2.2,r*.22)));
    float arm=.5+.5*cos(2.*(a-log(r)*1.9)+time*.04);
    float band=0.,edge=0.;
    for(int i=0;i<${RINGS};i++){
      float d=abs(r-radii[i]);
      band+=(1.-smoothstep(.42*band0,.78*band0,d))*lit[i];
      edge+=smoothstep(fwidth(r)*1.6,0.,abs(d-.86*band0))*lit[i];
    }
    float groove=.25+.75*pow(line(r,13.,1.),1.5)*(.45+.9*line(r,46.,7.));
    float sheen=pow(abs(cos(a+time*.05)),26.)*.5;
    vec3 c=mix(tint,tint2,smoothstep(3.,17.,r)),hot=mix(vec3(1.,.9,.74),c,smoothstep(1.6,5.5,r));
    float v=fall*(cloud*(.2+.36*arm)+band*groove*(.34+sheen+.34*cloud)+edge*.2);
    float fade=smoothstep(1.4,2.6,r)*(1.-smoothstep(${(OUT - 9).toFixed(1)},${OUT.toFixed(1)},r));
    gl_FragColor=vec4(hot,clamp(v*fade*energy,0.,1.));
  }`,
};

// a: açı, boy, parlaklık, evre
export const dust = {
  vertexShader: `attribute vec4 a;attribute vec3 col;uniform float time,px,energy;uniform vec3 tint,tint2;varying vec4 v;void main(){
    float r=position.x,t=a.x-time*.02;
    vec4 m=modelViewMatrix*vec4(cos(t)*r,position.y,-sin(t)*r,1.);
    gl_Position=projectionMatrix*m;gl_PointSize=clamp(a.y*px*1100./-m.z,.9*px,9.*px);
    vec3 c=mix(mix(tint,tint2,smoothstep(3.,17.,r)),col,.38);
    c=mix(vec3(1.,.93,.82),c,smoothstep(1.5,7.,r)*.86);
    v=vec4(c,a.z*energy*(.7+.3*sin(time*.9+a.w*60.))*smoothstep(1.,5.,-m.z));
  }`,
  fragmentShader: `varying vec4 v;void main(){${DOT}gl_FragColor=vec4(v.rgb,v.a*k);}`,
};

/** Yıldız: gövdesi plazma, tacı müzik gibi inip kalkan çubuklar. */
export const sun = {
  vertexShader: `varying vec2 p;void main(){p=uv*13.-6.5;${ON_SCREEN}}`,
  fragmentShader: `${NOISE}uniform float time,energy;uniform vec3 tint,tint2;varying vec2 p;void main(){
    float r=length(p),R=1.18,a=atan(p.y,p.x),al=0.;vec3 c=vec3(0.);
    float halo=exp(-max(r-R,0.)*1.05)*.7+exp(-max(r-R,0.)*.42)*.2;halo*=1.-smoothstep(4.6,6.4,r);
    c+=mix(tint,vec3(1.,.93,.82),exp(-max(r-R,0.)*1.9))*halo*energy;
    float n=132.,id=floor((a+3.14159265)/6.2831853*n),f=fract((a+3.14159265)/6.2831853*n),s=abs(id-n*.5);
    float lv=pow(noise(vec3(s*.17,time*1.15,2.)),2.2)*1.9+pow(noise(vec3(s*.55,time*2.6,8.)),3.)*.7;
    float in0=R+.17,h=in0+.05+lv,w=fwidth(r);
    float bar=smoothstep(.5,.36,abs(f-.5)*1.45)*smoothstep(in0-w,in0+w,r)*smoothstep(h+w,h-w,r);
    c+=mix(vec3(1.,.95,.86),mix(tint,tint2,smoothstep(.2,1.9,r-in0)),smoothstep(0.,.9,r-in0))*bar*.95*energy;
    if(r<R){
      float z=sqrt(R*R-r*r)/R,t=time*.09;vec3 q=vec3(p/R,z);q.xz=mat2(cos(t),sin(t),-sin(t),cos(t))*q.xz;
      float ht=smoothstep(.22,.74,fbm(q*2.7+fbm(q*3.6+time*.05)*2.1));
      vec3 b=mix(mix(tint,vec3(1.,.72,.4),.35)*1.08,vec3(1.,.97,.9),smoothstep(.0,.62,ht));
      b+=vec3(1.,.9,.7)*pow(z,3.)*.22;b=mix(b,tint*1.35+.12,pow(1.-z,2.6)*.7);
      float e=smoothstep(R,R-w*1.6,r);c=mix(c,b,e);al=e;
    }
    gl_FragColor=vec4(c,al);
  }`,
};

/** Gezegen: küreye sarılı kapak, yıldızdan gelen ışık, kendi renginde hava ve çok eklenen sanatçılarda halka. */
export const planet = {
  vertexShader: `varying vec2 q;varying float z0;void main(){q=(uv-.5)*${(WIDE * 2).toFixed(2)};vec4 m=modelViewMatrix*vec4(position,1.);z0=-m.z;gl_Position=projectionMatrix*m;}`,
  fragmentShader: `${NOISE}${WRAP}uniform sampler2D map;uniform float dim,glow,halo,show,focus,turn,ringed,lean;uniform vec3 own,sunDir;varying vec2 q;varying float z0;void main(){
    float r=length(q),w=fwidth(r),z=sqrt(max(0.,1.-r*r));vec3 n=vec3(q,z);float inside=smoothstep(1.,1.-w*1.5,r);
    vec3 c=texture2D(map,wrap(q,z,turn,.32)).rgb;
    float d=dot(n,sunDir),lit=smoothstep(-.85,.75,d),key=max(dot(n,normalize(vec3(-.45,.7,.6))),0.);
    c*=mix(1.,.76,smoothstep(.55,1.,dot(c,vec3(.3,.59,.11))));
    c*=.46+.42*lit+.26*key;c*=mix(1.,.62,smoothstep(.55,1.,r)*(1.-lit*.75));
    c+=mix(own,vec3(1.),.35)*pow(1.-z,2.6)*(.16+.95*lit+glow*.5);
    c+=vec3(1.)*pow(max(dot(reflect(vec3(0.,0.,-1.),n),normalize(vec3(-.5,.72,.5))),0.),26.)*.3;
    float side=r>.001?dot(q/r,sunDir.xy)*.5+.5:.5;
    float air=exp(-max(r-1.,0.)*6.5)*(1.-smoothstep(1.35,1.8,r))*((.13+.42*side)*halo+glow*.6);
    vec3 o=mix(own*air,c,inside);float al=inside;
    if(ringed>.5){
      float cs=cos(lean),sn=sin(lean);vec2 e=mat2(cs,-sn,sn,cs)*q;
      float er=length(vec2(e.x,e.y/.3)),we=fwidth(er);
      float band=smoothstep(1.26-we,1.26+we,er)*smoothstep(1.74+we,1.74-we,er);
      band*=.35+.65*smoothstep(.25,.6,noise(vec3(er*22.,2.,2.)));
      band*=1.-.85*smoothstep(we+.012,.0,abs(er-1.53));
      band*=1.-step(0.,e.y)*inside;
      o=mix(o,mix(own,vec3(1.,.96,.9),.55)*(.55+.5*side),band*.86);al=max(al,band*.8);
    }
    o*=mix(1.,.58,smoothstep(18.,48.,z0))*mix(.15,1.,dim);
    float v=show*smoothstep(2.5+5.*focus,5.+6.*focus,z0);if(v<.01)discard;
    gl_FragColor=vec4(o*v,al*v*mix(.9,1.,dim));
  }`,
};

/** Gezegenin diske vuran ışığı. */
export const pool = {
  vertexShader: `varying vec2 v;void main(){v=uv-.5;${ON_SCREEN}}`,
  fragmentShader: 'uniform vec3 col;uniform float o;varying vec2 v;void main(){float r=length(v)*2.;gl_FragColor=vec4(col,exp(-r*r*3.6)*(1.-smoothstep(.75,1.,r))*o);}',
};

export const label = {
  vertexShader: `varying vec2 v;void main(){v=uv;${ON_SCREEN}}`,
  fragmentShader: 'uniform sampler2D map;uniform float o;varying vec2 v;void main(){gl_FragColor=vec4(vec3(1.),texture2D(map,v).a*o);}',
};

/** Takımyıldız çizgisi ve kuyruklu yıldızın izi. */
export const trail = {
  vertexShader: 'attribute float o;uniform float px,size;varying float k0;void main(){k0=o;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(size*px*90./-m.z,2.*px,26.*px)*(.5+.5*min(o,1.));}',
  fragmentShader: `uniform vec3 col;varying float k0;void main(){if(k0<=0.)discard;${DOT}gl_FragColor=vec4(mix(col,vec3(1.),k*.6),k*min(k0,1.));}`,
};

/** Öne gelen gezegen. open 0'dan 1'e giderken küre, köşeleri yuvarlak kapağa açılır. */
export const front = {
  vertexShader: `varying vec2 q;void main(){q=(uv-.5)*2.6;${ON_SCREEN}}`,
  fragmentShader: `${WRAP}uniform sampler2D map;uniform vec2 tilt;uniform vec3 tint;uniform float open,turn;varying vec2 q;void main(){
    float R=mix(1.,.085,open);vec2 b=abs(q)-1.+R;
    float d=length(max(b,0.))+min(max(b.x,b.y),0.)-R,w=fwidth(d),a=smoothstep(w,-w,d),ball=1.-open;
    float r=min(length(q),1.),z=sqrt(max(0.,1.-r*r));
    vec3 c=texture2D(map,mix(wrap(q,z,turn,.32),q*.5+.5,smoothstep(.0,1.,open))).rgb;
    c*=mix(1.,.55+.6*max(dot(vec3(q,z),normalize(vec3(-.45,.7,.6))),0.),ball);
    c+=mix(tint,vec3(1.),.35)*pow(1.-z,2.6)*.8*ball;
    float s=q.x*.4+q.y*.3-.05-tilt.x*1.7+tilt.y*1.1;
    c+=exp(-s*s*16.)*.1*open+smoothstep(-.016,-.002,d)*.2*open;
    gl_FragColor=vec4(mix(tint*exp(-max(d,0.)*7.)*.55*ball,c,a),a);
  }`,
};

export const record = {
  vertexShader: `varying vec2 p;void main(){p=position.xy/.485;${ON_SCREEN}}`,
  fragmentShader: `${NOISE}uniform float turn;uniform vec2 tilt;uniform vec3 tint,tint2;varying vec2 p;void main(){
    float r=length(p),a=atan(p.y,p.x),w=fwidth(r),g=mix(noise(vec3(r*150.,1.,1.)),.5,smoothstep(.002,.008,w));
    float gap=smoothstep(.006,.0,abs(r-.56))+smoothstep(.006,.0,abs(r-.74))+smoothstep(.006,.0,abs(r-.88));
    float sh=pow(abs(cos(a-1.05-tilt.x*1.6)),18.)*.75+pow(abs(cos(a+.55-tilt.x*1.6)),50.)*.4;
    vec3 c=vec3(.028,.028,.034)+g*.03;
    c+=mix(vec3(.85,.9,1.),tint,.55)*sh*(.2+.42*g)*smoothstep(.36,.5,r);c-=gap*.02;c+=smoothstep(.985,1.,r)*.14;
    if(r<.35){
      vec2 q=vec2(cos(a-turn),sin(a-turn))*r;
      c=mix(tint,tint2,smoothstep(-.02,.02,q.y))*.92;c+=smoothstep(.012,.0,abs(r-.31))*.25;
      c=mix(c,vec3(.97),smoothstep(w,-w,abs(q.y+.13)-.012)*step(abs(q.x),.17)+smoothstep(w,-w,abs(q.y+.19)-.008)*step(abs(q.x),.11));
    }
    if(r<.035)c=vec3(.01);
    gl_FragColor=vec4(c,smoothstep(1.,1.-w*1.5,r));
  }`,
};

/** Açılan kapağın arkasındaki ışık huzmeleri. */
export const aura = {
  vertexShader: `varying vec2 v;void main(){v=uv*2.-1.;${ON_SCREEN}}`,
  fragmentShader: `${NOISE}uniform vec3 tint,tint2;uniform float o,time;varying vec2 v;void main(){
    float r=length(v),a=atan(v.y,v.x);
    float ray=.6+.8*noise(vec3(cos(a)*3.2,sin(a)*3.2,time*.16))*noise(vec3(cos(a)*9.,sin(a)*9.,time*.1+5.));
    float g=exp(-r*2.5)*ray*(1.-smoothstep(.7,1.,r));
    gl_FragColor=vec4(mix(tint,tint2,smoothstep(.15,.8,r)),g*o*1.05+(grain(gl_FragCoord.xy)-.5)/170.);
  }`,
};

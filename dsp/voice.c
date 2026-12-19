// Adapted from LXR DSPAudio for Rytvek, 2026-12-18.
// Copyright (C) 2012-2026 Erica Synths. GPL-3.0-only. See LICENSE and NOTICE.md.
#include "sine.h"
typedef unsigned int u32;
static float samples[403202];
static float clamp(float x){return x>1?1:x< -1?-1:x;}
static float absf(float x){return __builtin_fabsf(x);}
// Oscillator.c calcFmSineBlock with INTERPOLATE_FM_OSC, normalized output.
static float osc(u32 phase, int mod){
    u32 index=phase+((u32)mod<<17);
    u32 itg=index>>20, frac=index&0xfffff;
    int out=sine_table[itg++];
    out+=(int)(((long long)(sine_table[itg]-out)*frac)>>20);
    return out/32767.f;
}
// Decay.c DecayEg_calcSlopeValue. The host now specifies time in ms.
static float decay(float val,float slope){
    if(val<=0 || slope<=-1) return 0;
    return (1+slope)*val/(1+slope*absf(val));
}
// distortion.c distortion_calcSampleFloat
static float distort(float x,float shape){
    return (1+shape)*x/(1+shape*absf(x));
}
// Rytvek 3. Interpolate the host's modulation frames over 64 samples.
static float frames[6304*8];
__attribute__((export_name("controls")))
float* controls(void){return frames;}
__attribute__((export_name("render")))
float* render(int voice,int count,float sr,float hz,float ms,float sweep,float fm,float click,float coeff,float drive,float level,int modulated){
    if(count>403202)return 0;
    u32 seed=1234567,phase=1u<<30,m1=phase,m2=phase;
    int metal=voice>=4;
    float inc=4294967296.f*hz/sr, a=0,b=0;
    float d=drive*.0095f,shape=2*d/(1-d);
    float elapsed=0;
    for(int j=0;j<count;j++){
        float t=j/sr,progress=t*1000/ms,x;
        if(modulated){
            float *v=frames+8*(j/64),u=(j%64)/64.f;
            #define PARAM(n) (v[n]+u*(v[n+8]-v[n]))
            inc=4294967296.f*PARAM(0)/sr;
            progress=elapsed;
            elapsed+=1000/(sr*PARAM(1));
            sweep=PARAM(2);fm=PARAM(3);click=PARAM(4);coeff=PARAM(5);
            d=PARAM(6)*.0095f;shape=2*d/(1-d);level=PARAM(7);
            #undef PARAM
        }
        seed=seed*1664525u+1013904223u;
        float noise=seed/2147483648.f-1;
        if(metal){
            int mod=(int)(730*(sweep*osc(m1,0)+fm*osc(m2,0)));
            x=.72f*osc(phase,mod)+.28f*noise;
        }else if(voice==3){
            x=osc(phase,0)*(1-fm*.01f)*decay(1-progress,-.72f)+noise*fm*.01f;
        }else{
            x=osc(phase,(int)(235*fm*osc(m1,0)*decay(1-progress,-.87f)));
        }
        m1+=(u32)(inc*(metal?1.447f:2.013f));
        m2+=(u32)(inc*3.153f);
        phase+=(u32)(inc*(metal?1:1+sweep*.09f*decay(1-t*17,-.87f)));
        x=clamp(x+noise*click*.01f*decay(1-t*110,-.8f));
        // ResonantFilter.c SVF_calcBlockZDF, alternate two pole branch at q=0
        a=clamp(a+coeff*(x-a));
        b=clamp(b+coeff*(a-b));
        float amp=decay(1-progress/1.5f,-.89f);
        samples[j]=level*.01f*distort((metal?x-a:b)*amp*clamp(t*4000)*clamp((count-j)/80.f),shape);
    }
    return samples;
}

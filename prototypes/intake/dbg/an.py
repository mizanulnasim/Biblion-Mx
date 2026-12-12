import json, numpy as np, sys
D=json.load(open('dump.json'))
def get(ad,into,d):
    for x in D:
        if x['ad']==ad and x['into']==into and abs(x['d']-d)<1e-6: return np.array([np.nan if v is None else v for v in x['pr']])
ad=int(sys.argv[1]); into=int(sys.argv[2])
for d in map(float, sys.argv[3:]):
    s=get(ad,into,d); M=len(s)
    print('depth',d,'M',M,'nan',int(np.isnan(s).sum()), 'min', np.nanmin(s).round(2), 'mean', np.nanmean(s).round(2))
    if np.isnan(s).any(): continue
    x=np.linspace(-1,1,M); c=np.polyfit(x,s,3); z=s-np.polyval(c,x)
    N=1
    while N<4*M: N*=2
    S=np.abs(np.fft.fft(z*(0.5-0.5*np.cos(2*np.pi*np.arange(M)/(M-1))),N)[:N//2])**2
    i0=int(np.ceil(N*8/M)); i1=N//6; allv=S[i0:i1+1]; print('  median',np.median(allv).round(3),'max',allv.max().round(3), 'Pmax', N/(2*i0))
    idx=[k for k in range(i0,i1) if S[k]>S[k-1] and S[k]>=S[k+1]]
    idx=sorted(idx,key=lambda k:-S[k])[:8]
    print('  ', ', '.join(f'P={N/(2*k):.2f}:{S[k]:.3g}' for k in sorted(idx)))

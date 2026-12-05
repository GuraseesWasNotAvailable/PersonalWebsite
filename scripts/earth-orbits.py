# Checks candidate orbits for the picture in public/assets/sphere-3.js: how long the second satellite is in Earth's
# shadow each orbit, whether the power satellite, on the orbit over the line between day and night, can see it the
# whole time (the line between them stays above the air), and where both appear. Run: python scripts/earth-orbits.py
import numpy as np
R_E = 6371.0
def unit(v): return v / np.linalg.norm(v)

def run(beta_deg, incl_deg, lead_deg, hn=700, hr=550, air=100, yaw=0.12, pitch=0.3, quiet=False):
    rn, rr = 1 + hn / R_E, 1 + hr / R_E
    ax = np.cos(np.radians(90 - beta_deg))          # second orbit normal: its x part sets the angle to the power satellite's plane
    ay = np.cos(np.radians(incl_deg))                # y part sets the inclination to the equator
    az2 = 1 - ax * ax - ay * ay
    if az2 < 0: return None
    NR = np.array([ax, ay, -np.sqrt(az2)])
    X = np.array([1.0, 0, 0])
    L = unit(np.cross(X, NR)); M = np.cross(X, L); E2 = np.cross(NR, L)
    D = np.array([np.sin(yaw) * np.cos(pitch), np.sin(pitch), np.cos(yaw) * np.cos(pitch)])
    RT = np.array([np.cos(yaw), 0, -np.sin(yaw)]); UP = np.cross(D, RT)
    th = np.linspace(0, 2 * np.pi, 3601)[:-1]
    lead = np.radians(lead_deg)
    sat = rr * (np.outer(np.cos(th), L) + np.outer(np.sin(th), E2))
    nod = rn * (np.outer(np.cos(th + lead), L) + np.outer(np.sin(th + lead), M))
    shadow = (sat[:, 0] > 0) & (np.hypot(sat[:, 1], sat[:, 2]) < 1)
    d = sat - nod
    s = np.clip(-(nod * d).sum(1) / (d * d).sum(1), 0, 1)
    low = np.linalg.norm(nod + s[:, None] * d, axis=1)   # closest the line comes to Earth's centre
    ok = low > 1 + air / R_E
    frac = shadow.mean()
    covered = (shadow & ok).sum() / max(1, shadow.sum())
    margin_km = (low[shadow].min() - 1) * R_E if shadow.any() else None
    # where the middle of the shadow pass appears, and how far off Earth's disc
    mid = np.where(shadow)[0]
    k = mid[len(mid) // 2] if len(mid) else 0
    def scr(p): return (p @ RT, p @ UP, p @ D)
    if not quiet:
        print(f'beta {beta_deg} incl {incl_deg} lead {lead_deg}: in shadow {frac*100:.0f}% of the orbit, line of sight {covered*100:.0f}% of that, lowest line {margin_km:.0f} km')
        sx, sy, dz = scr(sat[k]); nx, ny, nz = scr(nod[k])
        print(f'   mid-shadow: receiver screen ({sx:.2f},{sy:.2f}) r={np.hypot(sx,sy):.2f} depth {dz:.2f}; power sat ({nx:.2f},{ny:.2f}) r={np.hypot(nx,ny):.2f} depth {nz:.2f}')
        sep = np.degrees(np.arccos(np.clip((unit(sat[0]) * unit(nod[0])).sum(), -1, 1)))
        print(f'   closest the two come: {np.degrees(np.arccos(np.clip(((sat/np.linalg.norm(sat,axis=1)[:,None])*(nod/np.linalg.norm(nod,axis=1)[:,None])).sum(1),-1,1))).min():.1f} degrees apart')
    return frac, covered, margin_km

for beta in (40, 45, 50):
    for incl in (53, 60):
        for lead in (-15, -10, 10, 15):
            run(beta, incl, lead)

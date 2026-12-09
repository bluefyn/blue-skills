#!/usr/bin/env python3
"""A Bluefyn film's sound: effects placed from the composition's own events, the ElevenLabs score, the narration on top.

    bluefyn-film mix <film>        → <film>/out/mix.wav (48 kHz stereo, −16 LUFS integrated, −3.5 dBTP)

1. Reads window.__events() and the narration plan from <film>/comp.html (Playwright), so a retimed beat takes its
   sound with it. Event kinds are listed in effects() below; comp.html emits them.
2. Effects: recorded sources from ElevenLabs Sound Effects (<film>/sfx/*.mp3, `bluefyn-film sound`) layered with
   onetake's synthesised materials (sfx_palette: air, glass, wood, sub, bubble), all in one shared room. Typing uses
   the Cherry MX Black key recordings in the plugin's assets/keys (MIT).
3. Music: <film>/music/score.mp3. Between the two T keys named by sound.json "pause" the score sinks under a low-pass
   and comes back on the yes; between the two lines named by "hold" it all but stops (a held breath).
4. The music sits 5 dB under the voice and ducks a further 7 dB while she talks; loudnorm to −16 LUFS / −3.5 dBTP.
"""
import json, os, pathlib, subprocess, sys
import numpy as np
from scipy import signal
from scipy.io import wavfile

FILM = pathlib.Path(sys.argv[1]).resolve()
PLUGIN = pathlib.Path(__file__).resolve().parents[1]
ONETAKE = pathlib.Path(os.environ.get("ONETAKE_DIR", pathlib.Path.home() / ".claude/skills/onetake"))
sys.path.insert(0, str(ONETAKE / "scripts"))
from sfx_palette import SR, Score, air, glass, wood, sub, bubble, lp, hp  # noqa: E402

KEYS = PLUGIN / "assets/keys"
SPEC = json.loads((FILM / "sound.json").read_text()) if (FILM / "sound.json").exists() else {}
OUT = FILM / "out"
rng = np.random.default_rng(11)


def decode(path, mono=True):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1" if mono else "2", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(float)
    return x if mono else x.reshape(-1, 2)


def sfx(name):
    x = decode(FILM / f"sfx/{name}.mp3")
    # trim leading silence so the sound lands on its event
    on = np.argmax(np.abs(x) > 0.02 * np.abs(x).max())
    x = x[max(0, on - int(0.004 * SR)):]
    return x / (np.abs(x).max() + 1e-9)


def events():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": 1920, "height": 1080})
        pg.goto((FILM / "comp.html").as_uri())
        pg.wait_for_function("window.__ready !== undefined")
        pg.evaluate("window.__ready")
        res = pg.evaluate("({ ev: window.__events(), T: Object.fromEntries(Object.entries(T).filter(([k, v]) => typeof v === 'number')), vo: window.VO })")
        b.close()
    return res


def key_sample(i):
    names = sorted(f for f in os.listdir(KEYS) if f.startswith("press-GENERIC"))
    sr, x = wavfile.read(KEYS / names[i % len(names)])
    x = x.astype(float) / (32768 if x.dtype == np.int16 else 1)
    x = x.mean(1) if x.ndim == 2 else x
    return signal.resample_poly(x, SR, sr) if sr != SR else x


# ── effects: recorded and synthesised, one room, fewer sounds than beats ─────────────────────────────────────────────
def effects(ev, dur):
    S = {n: sfx(n) for n in ("pop", "click", "whoosh", "swell", "chime", "slide", "logo", "paper") if (FILM / f"sfx/{n}.mp3").exists()}
    S.update({n: S.get("pop", wood(600, 0.05)) for n in ("pop", "click", "whoosh", "swell", "chime", "slide", "logo", "paper") if n not in S})
    s = Score(dur=dur, T60=1.0)
    P = s.place
    k = 0
    for e in ev:
        t, kind, pan, v = e["t"], e["kind"], e["pan"] * 0.6, e["v"]
        if kind == "click":
            P(S["click"], t, 0.34 * v, pan, 0.12); P(wood(240, 0.06), t, 0.12 * v, pan, 0.1)
        elif kind == "pop":
            P(S["pop"], t, 0.26 * v * rng.uniform(0.85, 1.05), pan, 0.25); P(bubble(470 + rng.uniform(-40, 40), 0.18), t + 0.005, 0.08 * v, pan, 0.3)
        elif kind == "key":
            P(key_sample(k), t, 0.42 * v * rng.uniform(0.75, 1.1), pan, 0.1); k += 1
        elif kind == "tick":
            P(glass(1047 + rng.uniform(0, 80), 0.45, 0.8), t, 0.1 * v, pan, 0.4)
        elif kind == "tock":
            P(wood(1100 + rng.uniform(-60, 60), 0.03), t, 0.12 * v, pan, 0.15)
        elif kind == "lock":
            P(wood(330, 0.05), t, 0.2 * v, pan, 0.15); P(glass(1568, 0.3, 0.5), t + 0.01, 0.05 * v, pan, 0.4)
        elif kind == "whoosh":
            P(S["whoosh"], t - 0.12, 0.34 * v, pan, 0.35, pan_to=-pan * 0.5)
        elif kind == "whoosh-small":
            P(S["whoosh"], t - 0.1, 0.18 * v, pan, 0.3); P(air(0.3, 320, 2400, 1.4), t - 0.05, 0.1 * v, pan, 0.4)
        elif kind == "open":
            P(air(0.36, 300, 2200, 1.4, 0.5), t - 0.03, 0.2 * v, pan, 0.4); P(S["pop"], t + 0.22, 0.14 * v, pan, 0.3)
        elif kind == "fold":
            P(air(0.32, 2200, 320, 1.4), t, 0.18 * v, 0, 0.4)
        elif kind == "slide":
            P(S["slide"], t - 0.04, 0.32 * v, pan, 0.25, pan_to=pan * 0.4)
        elif kind == "chime":
            P(S["chime"], t, 0.2 * v, pan, 0.45)
        elif kind == "scan":
            P(air(0.6, 900, 4200, 1.6, 0.4), t, 0.14 * v, pan, 0.4, pan_to=pan + 0.2)
        elif kind == "land":
            P(bubble(380, 0.24), t, 0.2 * v, pan, 0.3); P(sub(84, 0.3), t, 0.18 * v, pan, 0.2)
        elif kind == "ledger":
            # the loader's text running: quiet, uneven ticks, thinning as the blades settle
            for i in range(22):
                P(wood(900 + rng.uniform(-120, 160), 0.025), t + i * 0.1 + rng.uniform(0, 0.04), 0.04 * v * (1 - i / 30), rng.uniform(-0.4, 0.4), 0.15)
        elif kind == "blade":
            P(wood(260, 0.06), t, 0.2 * v, pan, 0.2); P(glass(784, 0.4, 0.8), t + 0.01, 0.05 * v, pan, 0.45)
        elif kind == "logo-soft":
            P(S["chime"], t, 0.12 * v, pan, 0.5); P(sub(52, 0.9), t, 0.22 * v, 0, 0.4); P(glass(1047, 1.2, 0.5), t + 0.02, 0.05 * v, 0, 0.6)
        elif kind == "stop":
            # the run holds: a soft low drop, the air going out of the room
            P(sub(46, 1.1), t, 0.5 * v, 0, 0.35); P(air(0.9, 1800, 160, 1.3, 0.25), t - 0.05, 0.22 * v, 0, 0.5); P(glass(311, 1.4, 0.4), t + 0.02, 0.06 * v, 0, 0.6)
        elif kind == "approve":
            P(S["chime"], t, 0.26 * v, pan, 0.45); P(glass(1568, 0.6, 0.7), t + 0.06, 0.06 * v, pan, 0.5)
        elif kind == "dawn":
            P(S["swell"], t - 0.15, 0.22 * v, 0.2, 0.55, pan_to=-0.2); P(air(1.4, 140, 3200, 1.1, 0.55), t - 0.05, 0.2 * v, 0.3, 0.7, pan_to=-0.3)
        elif kind == "pullout":
            P(air(1.1, 2600, 180, 1.2, 0.3), t, 0.24 * v, 0, 0.6)
        elif kind == "ticks":
            for i in range(18):
                P(wood(820 + i * 9, 0.03), t + i * 0.038, 0.07 * (1 - i / 24), -0.3 + i * 0.035, 0.15)
        elif kind == "gather":
            P(S["swell"], t - 0.35, 0.26, 0, 0.5); P(air(1.0, 3200, 160, 1.1, 0.75), t, 0.22, 0, 0.6)
        elif kind == "logo":
            P(S["logo"], t - 0.02, 0.5 * v, 0, 0.35); P(sub(46, 1.4), t, 0.3, 0, 0.45)
        elif kind == "hit":
            # a cut on a word: a round low hit with the pop on top
            P(sub(60, 0.45), t, 0.42 * v, 0, 0.3); P(S["pop"], t, 0.32 * v, pan, 0.3); P(glass(784 + rng.uniform(0, 120), 0.5, 0.8), t + 0.01, 0.06 * v, pan, 0.5)
        elif kind == "paper":
            # a sheet set down: the recorded paper, a soft low thud under it
            P(S["paper"], t - 0.03, 0.3 * v, pan, 0.2); P(sub(72, 0.25), t, 0.1 * v, pan, 0.2)
        elif kind == "tag":
            P(glass(1319, 1.2, 0.5), t, 0.05 * v, 0, 0.6)
    return s.mix(peak_db=-8.0)


# ── music ───────────────────────────────────────────────────────────────────────────────────────────────────────────
def sstep(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


VO = None


def music(T, dur):
    N = int(SR * dur)
    m = decode(FILM / "music/score.mp3", mono=False)
    m = np.pad(m, ((0, max(0, N - len(m))), (0, 0)))[:N]
    t = np.arange(N) / SR
    # the pause: between the two T keys in sound.json "pause" the score sinks under a low-pass and drops back
    b, a = signal.butter(2, 380 / (SR / 2))
    low = np.stack([signal.filtfilt(b, a, m[:, c]) for c in (0, 1)], 1)
    k = np.zeros(N)
    p0, p1 = SPEC.get("pause", ["STOP", "UNDIM"])
    if p0 in T and p1 in T:
        k = sstep(T[p0] - 0.05, T[p0] + 0.6, t) * (1 - sstep(T[p1] - 0.05, T[p1] + 0.5, t))
    gain = 1 - 0.45 * k
    # the held breath: between the two narration lines in sound.json "hold" the music all but stops
    ln = {l["id"]: l for l in VO["lines"]}
    hold = SPEC.get("hold")
    if hold and hold[0] in ln and hold[1] in ln:
        h0, h1 = ln[hold[0]]["end"] + 0.05, ln[hold[1]]["start"] - 0.1
        gain *= 1 - 0.93 * sstep(h0, h0 + 0.3, t) * (1 - sstep(h1 - 0.1, h1 + 0.2, t))
    m = (m * (1 - k)[:, None] + low * k[:, None]) * gain[:, None]
    # in and out: a short fade at the head, and the tail gone by the end card's hold
    m *= sstep(0.0, 0.5, t)[:, None] * (1 - sstep(dur - 2.4, dur - 0.2, t))[:, None]
    m = np.stack([hp(m[:, c], 32) for c in (0, 1)], 1)
    return m / (np.abs(m).max() + 1e-9)


def duck_env(voice, dur):
    """−7 dB under the voice: fast attack, ~350 ms release, from the voice's 5 ms RMS"""
    H = 240
    mono = voice.mean(1); n = len(mono) // H
    rms = np.sqrt((mono[:n * H].reshape(n, H) ** 2).mean(1) + 1e-12)
    on = (20 * np.log10(rms) > -42).astype(float)
    target = 10 ** (-7 / 20)
    att, rel = np.exp(-H / (0.03 * SR)), np.exp(-H / (0.35 * SR))
    y, out = 0.0, np.empty(n)
    for i, v in enumerate(on):
        c = att if v > y else rel
        y = c * y + (1 - c) * v
        out[i] = y
    g = 1 - (1 - target) * out
    return np.pad(np.repeat(g, H), (0, len(mono) - n * H), mode="edge")


def main():
    OUT.mkdir(exist_ok=True)
    res = events()
    global VO
    T, ev, VO = res["T"], res["ev"]["events"], res["vo"]
    dur = res["ev"]["T"]
    sr, voice = wavfile.read(FILM / "vo/voice.wav")
    voice = voice.astype(float) / 32768
    N = int(SR * dur)
    voice = np.pad(voice, ((0, max(0, N - len(voice))), (0, 0)))[:N]
    fx = effects(ev, dur)[:N]
    mu = music(T, dur)[:N]
    # levels against the voice: music −5 dB under the voice's speaking RMS, ducked a further 7 dB while she talks
    speaking = voice.mean(1)[np.abs(voice.mean(1)) > 0.01]
    v_rms = np.sqrt(np.mean(speaking ** 2))
    m_rms = np.sqrt(np.mean(mu[np.abs(mu.mean(1)) > 0.005] ** 2))
    mu = mu * (v_rms / m_rms) * 10 ** (-5 / 20)
    mu = mu * duck_env(voice, dur)[:, None]
    fx = fx * 0.8
    mix = voice + mu + fx
    raw = OUT / "mix-raw.wav"
    wavfile.write(raw, SR, (np.clip(mix, -1, 1) * 32767).astype(np.int16))
    meas = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(raw), "-af", "loudnorm=I=-16:TP=-3.5:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    js = json.loads(meas[meas.rindex("{"):meas.rindex("}") + 1])
    af = (f"loudnorm=I=-16:TP=-3.5:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:measured_LRA={js['input_lra']}"
          f":measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true,aresample=48000")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", af, "-ar", "48000", str(OUT / "mix.wav")], check=True)
    print(f"{OUT / 'mix.wav'}: {len(ev)} events, {dur:.2f} s, measured {js['input_i']} LUFS → −16")


if __name__ == "__main__":
    main()

# Delivery Kalesh (Rajdev Edition) — 250 Dialogue Clip Guide

Is game mein **10 alag game events × 25 clips = TOTAL 250 dialogue slots** + **1 custom background song (`song.mp3`)** hain.

Aap **2 tarike** se apne chhote audio clips add kar sakte ho:

---

## Tarika 1: Seedhe Game Ke Andar Upload (Auto-Detect!)
1. Game kholo aur **"Audio Clips (250)"** button dabao.
2. Apne `.mp3`, `.wav`, `.ogg`, ya `.m4a` clips ko ek saath select karke upload karo.
3. Game **file ke naam se khud pehchaan lega** ki kaunsi clip kis event pe bajni hai! (Browser ke IndexedDB mein save rehta hai — refresh karne pe bhi gayab nahi hoga.)

---

## Tarika 2: GitHub Pages Repo Mein Daalna (`public/audio/`)
1. Apni saari MP3/WAV files yahan `public/audio/` folder mein copy karo.
2. `public/audio/manifest.json` mein un files ka naam daal do. Example:

```json
{
  "version": 1,
  "song": "song.mp3",
  "clips": [
    "auto_01.mp3",
    "auto_02.mp3",
    "bus_01.mp3",
    "cow_01.mp3",
    "barricade_01.mp3",
    "turn_01.mp3",
    "fall_01.mp3",
    "steal_01.mp3",
    "horn_01.mp3",
    "start_01.mp3",
    "finish_01.mp3"
  ]
}
```
3. Ab `npm run build` karke `dist/` ko GitHub Pages pe deploy kar do — game saare clips automatically detect karke chala dega!

---

## Exact 250 Slot Filenames Table

| Event | Global Slots | File Name Format | Kab Bajega |
|---|---|---|---|
| **Auto Se Takkar** | `001` – `025` | `auto_01.mp3` … `auto_25.mp3` | Auto-rickshaw se takrane pe |
| **Bus Se Takkar** | `026` – `050` | `bus_01.mp3` … `bus_25.mp3` | City bus se bhidne pe |
| **Gaay Se Takkar** | `051` – `075` | `cow_01.mp3` … `cow_25.mp3` | Sadak ki gaay se takrane pe |
| **Barricade / Rival** | `076` – `100` | `barricade_01.mp3` … `barricade_25.mp3` | Barricade, cone ya rival shove se udne pe |
| **Mud Ke Girna** | `101` – `125` | `turn_01.mp3` … `turn_25.mp3` | Tez mod pe skid hoke girne pe |
| **Normal Girna** | `126` – `150` | `fall_01.mp3` … `fall_25.mp3` | Puddle, kichad ya curb pe slip hone pe |
| **Parcel Kalesh** | `151` – `175` | `steal_01.mp3` … `steal_25.mp3` | Parcel milne ya chheenne pe |
| **Horn & Chai Boost** | `176` – `200` | `horn_01.mp3` … `horn_25.mp3` | Horn bajane ya Chai Nitro Boost pe |
| **Race Start** | `201` – `225` | `start_01.mp3` … `start_25.mp3` | Race shuru hone pe |
| **Win / Lose Finish** | `226` – `250` | `finish_01.mp3` … `finish_25.mp3` | Race khatam hone (jeet/haar) pe |
| **Background Song** | `Song` | `song.mp3` | Poora race background music |

### Extra Auto-Detect Names (agar aap simple naam rakho)
Game ye aliases bhi automatically detect karta hai:
- `rickshaw_01.mp3` → `auto_01`
- `gaay_01.mp3` / `gai_01.mp3` → `cow_01`
- `mod_01.mp3` / `drift_01.mp3` → `turn_01`
- `gir_01.mp3` / `slip_01.mp3` → `fall_01`
- `parcel_01.mp3` → `steal_01`
- `boost_01.mp3` / `chai_01.mp3` → `horn_01`
- `win_01.mp3` / `lose_01.mp3` → `finish_01`
- `001.mp3` … `250.mp3` → direct global slot `1`–`250`
- `music.mp3` / `bgm.mp3` → Background Song

---

## Voice Mode Note
Default mode **`Clips Only (No Robot Voice)`** hai — robotic browser sound off rehta hai. Jab aap real clips upload karoge, wahi crystal-clear sound bajega! Agar bina clips ke text sunna ho toh **Controls & Settings → Dialogue Voice Mode** mein jakar **Browser Voice** ON kar sakte ho.

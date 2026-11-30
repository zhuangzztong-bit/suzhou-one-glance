import * as THREE from "three";

export function makeRng(seed = 20261128) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Refined 3-step Suzhou ink-wash cel ramp (clean sunlit face, soft midtone, cool-ink shadow)
function createToonRamp() {
  const data = new Uint8Array([
    148, 154, 168, 255, // shade
    218, 219, 222, 255, // mid
    255, 255, 255, 255, // lit
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvasTexture(w, h, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  drawFn(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  return t;
}

export function createSuzhouMaterials() {
  const ramp = createToonRamp();
  const rng = makeRng(20261128);

  const toon = (color, opts = {}) =>
    new THREE.MeshToonMaterial({
      color,
      gradientMap: ramp,
      ...opts,
    });

  // 1. Authentic Suzhou Xuan-paper white lime wall (粉墙 #EFEBE0) with delicate rain-wash ink patina (P1_pingjiang_1.png!)
  const whiteWallTex = makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#EFECE2";
    g.fillRect(0, 0, w, h);
    // Subtle vertical rain-wash streaks under eaves (authentic Jiangnan stucco patina)
    for (let i = 0; i < 90; i++) {
      const x = rng() * w;
      const sw = 3 + rng() * 14;
      const sh = 40 + rng() * 210;
      const grad = g.createLinearGradient(0, 0, 0, sh);
      grad.addColorStop(0, "rgba(86, 94, 96, 0.16)");
      grad.addColorStop(1, "rgba(86, 94, 96, 0.0)");
      g.fillStyle = grad;
      g.fillRect(x, 0, sw, sh);
    }
    // Delicate mottled Xuan plaster texture
    for (let i = 0; i < 420; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 8 + rng() * 26;
      g.fillStyle = rng() > 0.5 ? "rgba(255, 253, 248, 0.14)" : "rgba(182, 178, 168, 0.10)";
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    // Granite stone water-plinth band along bottom 13%
    g.fillStyle = "#8C8D88";
    g.fillRect(0, h * 0.87, w, h * 0.13);
    g.fillStyle = "#5B6061";
    g.fillRect(0, h * 0.87, w, 3);
    for (let x = 0; x < w; x += 64) {
      g.fillRect(x, h * 0.87, 2, h * 0.13);
    }
  });

  // 2. Scalloped Jiangnan small Dai-tile roof (小青瓦 / 黛瓦 #2E3B3F, matching P1_pingjiang_1.png!)
  const daiTileTex = makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#2E3A3E";
    g.fillRect(0, 0, w, h);
    // Crisp curved barrel-tile ridges (筒瓦垄)
    for (let x = 0; x < w; x += 14) {
      const grad = g.createLinearGradient(x, 0, x + 14, 0);
      grad.addColorStop(0.0, "#1E272A");
      grad.addColorStop(0.35, "#3E4D52");
      grad.addColorStop(0.65, "#4E5F64");
      grad.addColorStop(1.0, "#1D2629");
      g.fillStyle = grad;
      g.fillRect(x, 0, 14, h);
    }
    // Horizontal overlapping tile courses
    for (let y = 0; y < h; y += 22) {
      g.fillStyle = "rgba(14, 20, 22, 0.42)";
      g.fillRect(0, y, w, 2.5);
      g.fillStyle = "rgba(140, 160, 166, 0.10)";
      g.fillRect(0, y + 3, w, 1.5);
    }
  }, 2, 2);

  // 3. Weathered Suzhou granite stone blocks (花岗岩条石, P4_bridge_1.jpg & P2.jpg!)
  const stoneTex = makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#A49E92";
    g.fillRect(0, 0, w, h);
    const rows = 10;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = (r % 2) * 56;
      for (let x = -off; x < w; x += 112) {
        const v = 152 + Math.floor((rng() - 0.5) * 20);
        g.fillStyle = `rgb(${v + 5}, ${v + 1}, ${v - 8})`;
        g.fillRect(x + 1.5, y + 1.5, 109, rh - 3);
      }
      g.fillStyle = "#5F5E56";
      g.fillRect(0, y, w, 2.5);
    }
    // Subtle dark moss/waterline wash near bottom
    const moss = g.createLinearGradient(0, h * 0.72, 0, h);
    moss.addColorStop(0, "rgba(48, 66, 54, 0.0)");
    moss.addColorStop(1, "rgba(38, 56, 44, 0.45)");
    g.fillStyle = moss;
    g.fillRect(0, h * 0.72, w, h * 0.28);
  });

  // 4. Xiangmen historic fine grey city brick (青砖城墙 #64615B / #404446, crisp mortar joints!)
  const cityBrickTex = makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#62605B";
    g.fillRect(0, 0, w, h);
    const rows = 36;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const off = (r % 2) * 22;
      for (let x = -off; x < w; x += 44) {
        const v = 94 + Math.floor((rng() - 0.5) * 18);
        g.fillStyle = `rgb(${v + 2}, ${v + 1}, ${v - 2})`;
        g.fillRect(x + 1, y + 1, 42, rh - 1.5);
      }
      g.fillStyle = "#434546";
      g.fillRect(0, y, w, 1.2);
    }
  });

  // 5. Traditional Jiangnan carved wooden lattice window (格扇花格窗, warm glowing interior, P1 & X2!)
  const latticeTex = makeCanvasTexture(256, 512, (g, w, h) => {
    // Upper 68%: glowing warm paper-backed lattice; Lower 32%: carved dark-wood wainscot panel (裙板)
    const glowGrad = g.createRadialGradient(w * 0.5, h * 0.36, 12, w * 0.5, h * 0.36, w * 0.85);
    glowGrad.addColorStop(0, "#FFE3A6");
    glowGrad.addColorStop(0.6, "#DE9F52");
    glowGrad.addColorStop(1, "#A8692B");
    g.fillStyle = glowGrad;
    g.fillRect(0, 0, w, h * 0.68);

    // Dark carved wood wainscot base
    g.fillStyle = "#3E261C";
    g.fillRect(0, h * 0.68, w, h * 0.32);
    g.strokeStyle = "#5A3828";
    g.lineWidth = 4;
    g.strokeRect(16, h * 0.72, w - 32, h * 0.24);

    // Intricate ice-ray / traditional Suzhou wooden lattice mullions
    g.strokeStyle = "#3B2218";
    g.lineWidth = 8;
    g.strokeRect(4, 4, w - 8, h * 0.68 - 4);
    g.lineWidth = 4;
    for (let x = 42; x < w; x += 42) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, h * 0.68);
      g.stroke();
    }
    for (let y = 38; y < h * 0.68; y += 38) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
  });

  // 6. SLEEK ARCHITECTURAL GATE OF THE ORIENT GLASS CURTAIN WALL (matching G1.jpg, G2.jpg, G3.jpg, GT_orient_3.jpg!)
  //    NO giant Tetris yellow blocks! Smooth silver-blue reflective glass + crisp horizontal floor spandrels + fine vertical mullions!
  const orientFacadeTex = makeCanvasTexture(512, 1024, (g, w, h) => {
    // Vertical dusk-sky gradient reflected across the 301.8m sleek glass curtain wall
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "#86A4C2"); // crisp sky reflection near crown
    grad.addColorStop(0.28, "#6E8AA8");
    grad.addColorStop(0.55, "#4E6888");
    grad.addColorStop(0.82, "#354B69");
    grad.addColorStop(1.0, "#23344A");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Subtle soft rose-blue horizon reflection sheen mid-tower (gives real glass depth!)
    const sheen = g.createLinearGradient(0, h * 0.25, w, h * 0.72);
    sheen.addColorStop(0, "rgba(182, 148, 174, 0.0)");
    sheen.addColorStop(0.5, "rgba(202, 166, 190, 0.16)");
    sheen.addColorStop(1, "rgba(140, 172, 208, 0.0)");
    g.fillStyle = sheen;
    g.fillRect(0, 0, w, h);

    // 76 real architectural floors: crisp horizontal spandrel louvers + sleek subtle interior strips!
    const floors = 76;
    const fh = h / floors;
    for (let f = 0; f < floors; f++) {
      const y = f * fh;
      if (f === 18 || f === 38 || f === 56) {
        g.fillStyle = "#202E42";
        g.fillRect(0, y, w, fh * 1.15);
      } else {
        for (let col = 0; col < 32; col++) {
          const r = rng();
          if (r < 0.065) {
            const span = 1 + Math.floor(rng() * 3);
            g.fillStyle = r < 0.04 ? "rgba(232, 204, 146, 0.68)" : "rgba(202, 224, 246, 0.58)";
            g.fillRect(col * 16 + 1, y + fh * 0.34, span * 16 - 2, fh * 0.42);
            col += span;
          }
        }
      }
      // Crisp horizontal silver-white aluminum floor spandrel bar (signature horizontal rhythm in GT_orient_3.jpg!)
      g.fillStyle = "#BED0E2";
      g.fillRect(0, y, w, 1.4);
      g.fillStyle = "rgba(24, 36, 54, 0.50)";
      g.fillRect(0, y + 1.4, w, 1.2);
    }
    // Fine vertical silver-blue curtain-wall mullions
    g.fillStyle = "rgba(216, 228, 242, 0.30)";
    for (let x = 0; x < w; x += 8) {
      g.fillRect(x, 0, 0.8, h);
    }
  });

  const orientEmissiveTex = makeCanvasTexture(512, 1024, (g, w, h) => {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, w, h);
    const floors = 76;
    const fh = h / floors;
    for (let f = 0; f < floors; f++) {
      const y = f * fh;
      if (f % 2 === 0 && f !== 18 && f !== 38 && f !== 56) {
        g.fillStyle = "rgba(130, 168, 214, 0.22)";
        g.fillRect(0, y + 0.5, w, 1.0);
      }
      if (f === 18 || f === 38 || f === 56) continue;
      for (let col = 0; col < 32; col++) {
        const r = rng();
        if (r < 0.05) {
          const span = 1 + Math.floor(rng() * 3);
          g.fillStyle = r < 0.032 ? "rgba(232, 198, 130, 0.74)" : "rgba(190, 216, 242, 0.62)";
          g.fillRect(col * 16 + 1, y + fh * 0.36, span * 16 - 2, fh * 0.38);
          col += span;
        }
      }
    }
  });

  // 7. SLEEK SUZHOU CENTER / CBD CURTAIN-WALL FACADE (matching G3.jpg: dark reflective glass + ultra-thin crisp horizontal light bands!)
  const cbdFacadeTex = makeCanvasTexture(512, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#394D68");
    grad.addColorStop(1, "#223145");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 18) {
      g.fillStyle = "#5B7290";
      g.fillRect(0, y, w, 2.2);
      // Restrained thin office window bars
      for (let x = 0; x < w; x += 48) {
        if (rng() < 0.14) {
          g.fillStyle = rng() < 0.6 ? "rgba(226, 198, 140, 0.65)" : "rgba(194, 218, 242, 0.55)";
          g.fillRect(x + 4, y + 5, 36, 7);
        }
      }
    }
    g.fillStyle = "rgba(20, 30, 44, 0.45)";
    for (let x = 0; x < w; x += 24) g.fillRect(x, 0, 1.2, h);
  });

  const cbdEmissiveTex = makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 18) {
      if ((y / 18) % 2 === 0) {
        g.fillStyle = "rgba(198, 216, 238, 0.28)";
        g.fillRect(0, y + 1, w, 1.5);
      }
      for (let x = 0; x < w; x += 48) {
        if (rng() < 0.10) {
          g.fillStyle = rng() < 0.6 ? "rgba(226, 194, 128, 0.72)" : "rgba(182, 210, 238, 0.60)";
          g.fillRect(x + 4, y + 5, 34, 6);
        }
      }
    }
  });

  // 8. REFINED ATMOSPHERIC SUZHOU CORRIDOR ARCHITECTURE (NO ugly repetitive polka-dot orange grids!)
  //    Clean muted ink-slate architectural massing with thin horizontal floor moldings & sparse, poetic twilight windows!
  const corridorFacadeTex = makeCanvasTexture(512, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#6E7987");
    grad.addColorStop(1, "#555F6C");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 26) {
      // Soft recessed floor band
      g.fillStyle = "rgba(38, 46, 58, 0.36)";
      g.fillRect(0, y + 8, w, 11);
      // Thin architectural cornice line
      g.fillStyle = "rgba(166, 176, 188, 0.22)";
      g.fillRect(0, y, w, 2);
      // Sparse, varied, realistic twilight windows (only ~7% lit — serene, NOT noisy polka dots!)
      for (let x = 10; x < w - 24; x += 42) {
        const r = rng();
        if (r < 0.075) {
          g.fillStyle = r < 0.055 ? "#DEC086" : "#BCCFE2";
          g.fillRect(x, y + 10, 22, 7);
        }
      }
    }
    // Subtle vertical structural pilasters
    g.fillStyle = "rgba(44, 52, 64, 0.25)";
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 3, h);
  });

  const corridorEmissiveTex = makeCanvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 26) {
      for (let x = 10; x < w - 24; x += 42) {
        const r = rng();
        if (r < 0.065) {
          g.fillStyle = r < 0.048 ? "rgba(226, 188, 122, 0.65)" : "rgba(176, 206, 232, 0.50)";
          g.fillRect(x, y + 10, 20, 6);
        }
      }
    }
  });

  const materials = {
    ramp,
    // Pingjiang palette (crisp Xuan white + deep Dai tile + weathered granite + vermilion silk lanterns)
    whiteWall: toon("#FFFFFF", { map: whiteWallTex }),
    whiteWallPlain: toon("#EFECE2"),
    whiteWallWarm: toon("#E8E1D1"),
    daiTile: toon("#FFFFFF", { map: daiTileTex, side: THREE.DoubleSide }),
    daiTilePlain: toon("#2D3A3E", { side: THREE.DoubleSide }),
    stone: toon("#FFFFFF", { map: stoneTex }),
    stoneLight: toon("#B8B2A6"),
    stoneDark: toon("#6A6860"),
    darkWood: toon("#3C281E"),
    warmWood: toon("#66442E"),
    redWood: toon("#692B22"),
    willowLeaf: toon("#3A5B53"),
    willowLeafLight: toon("#50766B"),
    willowTendril: toon("#476D62"),
    mossGreen: toon("#46644E"),
    boatWood: toon("#744E30"),
    boatAwning: toon("#443A32"),
    bambooHat: toon("#C8B48A"),
    latticeLit: new THREE.MeshToonMaterial({
      color: "#FFFFFF",
      map: latticeTex,
      gradientMap: ramp,
      emissive: new THREE.Color("#E29A45"),
      emissiveMap: latticeTex,
      emissiveIntensity: 0.42,
    }),
    // Traditional Pingjiang red-amber silk lantern (matching P1_pingjiang_1.png!)
    redLanternGlow: new THREE.MeshBasicMaterial({ color: "#F26E4B" }),
    lanternGlow: new THREE.MeshBasicMaterial({ color: "#FFD68C" }),
    amberGlow: new THREE.MeshBasicMaterial({ color: "#E8AE5E" }),
    archSoftWash: new THREE.MeshBasicMaterial({ color: "#E5B772" }),
    goldTrim: new THREE.MeshBasicMaterial({ color: "#DFBE76" }),

    // Xiangmen palette
    cityBrick: toon("#FFFFFF", { map: cityBrickTex }),
    cityBrickDark: toon("#434648"),
    cityPlinth: toon("#A6A196"),
    marbleWhite: toon("#DEDBD2"),
    xiangmenTile: toon("#273236", { side: THREE.DoubleSide }),
    xiangmenAmberLit: new THREE.MeshToonMaterial({
      color: "#DF9C4E",
      gradientMap: ramp,
      emissive: new THREE.Color("#E89B42"),
      emissiveIntensity: 0.72,
    }),
    plaqueBlack: toon("#1D2024"),

    // Gate of the Orient & Jinji Lake CBD palette
    orientGlass: new THREE.MeshToonMaterial({
      color: "#FFFFFF",
      map: orientFacadeTex,
      gradientMap: ramp,
      emissive: new THREE.Color("#FFFFFF"),
      emissiveMap: orientEmissiveTex,
      emissiveIntensity: 0.55,
    }),
    orientTrim: toon("#C6D4E4"),
    orientDark: toon("#263549"),
    orientArchGlow: new THREE.MeshBasicMaterial({ color: "#ECCD8A" }),
    cbdGlass: new THREE.MeshToonMaterial({
      color: "#FFFFFF",
      map: cbdFacadeTex,
      gradientMap: ramp,
      emissive: new THREE.Color("#FFFFFF"),
      emissiveMap: cbdEmissiveTex,
      emissiveIntensity: 0.50,
    }),
    cbdPodium: toon("#3C5069"),
    cbdLightBand: new THREE.MeshBasicMaterial({ color: "#E8CE96" }),
    coolLightBand: new THREE.MeshBasicMaterial({ color: "#D4E4F6" }),

    // Corridor & Ground (refined muted ink-slate tones)
    groundOldTown: toon("#747874"),
    groundCorridor: toon("#464E58"),
    groundPark: toon("#354F49"),
    roadSurface: toon("#454C55"),
    corridorBuilding: new THREE.MeshToonMaterial({
      color: "#FFFFFF",
      map: corridorFacadeTex,
      gradientMap: ramp,
      emissive: new THREE.Color("#FFFFFF"),
      emissiveMap: corridorEmissiveTex,
      emissiveIntensity: 0.35,
    }),
    eastBankSkyline: toon("#273952"),
    oldTownWall: toon("#E7E2D4"),
    oldTownRoof: toon("#2F3B3F"),

    updateForTime(tNorm) {
      const dusk = THREE.MathUtils.smoothstep(tNorm, 0.14, 0.90);
      materials.latticeLit.emissiveIntensity = 0.24 + dusk * 0.78;
      materials.xiangmenAmberLit.emissiveIntensity = 0.38 + dusk * 0.92;
      materials.orientGlass.emissiveIntensity = 0.22 + dusk * 0.78;
      materials.cbdGlass.emissiveIntensity = 0.22 + dusk * 0.85;
      materials.corridorBuilding.emissiveIntensity = 0.10 + dusk * 0.58;
    },
  };

  return materials;
}

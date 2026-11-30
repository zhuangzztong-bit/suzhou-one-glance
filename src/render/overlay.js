import * as THREE from "three";

// Offline high-resolution Title + OSM Attribution overlay using bundled NotoSerifSC-VF.ttf (SIL OFL 1.1)
export async function createTitleOverlay(width, height, timeline) {
  const fontUrl = "./src/assets/fonts/NotoSerifSC-VF.ttf";
  const fontFace = new FontFace("SuzhouNotoSerifSC", `url(${fontUrl})`, {
    style: "normal",
    weight: "300 700",
  });
  await fontFace.load();
  document.fonts.add(fontFace);
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  const s = width / 2160; // scales proportionally for 1080x540 preview and 2160x1080 final!

  g.clearRect(0, 0, width, height);

  // =========================================================================
  // 1. MAIN BILINGUAL TITLE (VISUAL_STYLE.md: 中文 86-106px, 英文 25-32px, >=5% margin, over Jinji Lake negative space)
  //    Placed elegantly in the lower-right lake open water negative space (right-aligned at 93.5% X, 76%-84% Y)
  // =========================================================================
  const marginX = width * 0.935;
  const titleY = height * 0.775;
  const subY = height * 0.842;

  g.save();
  g.textAlign = "right";
  g.textBaseline = "middle";

  // Subtle dark-indigo ink backing shadow for effortless legibility over shimmering water reflections
  g.shadowColor = "rgba(12, 20, 36, 0.88)";
  g.shadowBlur = 22 * s;
  g.shadowOffsetX = 0;
  g.shadowOffsetY = 4 * s;

  // Main Chinese Title: 姑苏·一眼千年 (98 px at 2160x1080)
  const mainTitle = timeline.title || "姑苏·一眼千年";
  g.font = `600 ${Math.round(98 * s)}px "SuzhouNotoSerifSC", "Noto Serif SC", serif`;
  g.fillStyle = "#F6F0E2";
  // Gentle poetic letter spacing drawn per character so middle dot · is perfectly balanced
  const chars = [...mainTitle];
  const letterGap = 10 * s;
  const widths = chars.map((ch) => g.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + letterGap * (chars.length - 1);
  let curX = marginX - totalW;
  g.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    g.fillText(chars[i], curX, titleY);
    curX += widths[i] + letterGap;
  }

  // Delicate champagne hairline divider between Chinese & English title
  g.shadowBlur = 10 * s;
  g.fillStyle = "rgba(224, 189, 120, 0.78)";
  g.fillRect(marginX - totalW, titleY + 50 * s, totalW, Math.max(1.5, 2.2 * s));

  // English Subtitle: SUZHOU · A GLIMPSE THROUGH TIME (28 px at 2160x1080)
  const subTitle = timeline.subtitle || "SUZHOU · A GLIMPSE THROUGH TIME";
  g.font = `400 ${Math.round(28 * s)}px "SuzhouNotoSerifSC", Georgia, serif`;
  g.fillStyle = "#E7D5AE";
  g.textAlign = "right";
  g.fillText(subTitle, marginX, subY);
  g.restore();

  // =========================================================================
  // 2. OSM ATTRIBUTION (VISUAL_STYLE.md & GEOGRAPHY.md: two crisp lines, ~26 px, >=5% from edges)
  //    Line 1: © OpenStreetMap contributors
  //    Line 2: openstreetmap.org/copyright
  // =========================================================================
  g.save();
  const osmX = width * 0.06;
  const osmY1 = height * 0.875;
  const osmY2 = height * 0.912;
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.shadowColor = "rgba(10, 18, 32, 0.90)";
  g.shadowBlur = 14 * s;
  g.shadowOffsetY = 2 * s;
  g.font = `400 ${Math.round(26 * s)}px "SuzhouNotoSerifSC", "Segoe UI", sans-serif`;
  g.fillStyle = "rgba(232, 238, 246, 0.92)";
  g.fillText("© OpenStreetMap contributors", osmX, osmY1);
  g.font = `400 ${Math.round(23 * s)}px "SuzhouNotoSerifSC", "Segoe UI", sans-serif`;
  g.fillStyle = "rgba(206, 218, 232, 0.84)";
  g.fillText("openstreetmap.org/copyright", osmX, osmY2);
  g.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace; // Overlay canvas is already sRGB-painted; composite directly on post-sRGB output!
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const fadeStart = timeline.overlays?.title?.fadeInStartFrame ?? 810;
  const fullFrame = timeline.overlays?.title?.fullOpacityFrame ?? 828;

  function alphaAtFrame(frameFloat) {
    if (frameFloat < fadeStart) return 0;
    if (frameFloat >= fullFrame) return 1;
    const t = (frameFloat - fadeStart) / Math.max(1, fullFrame - fadeStart);
    return t * t * (3 - 2 * t);
  }

  return { texture, canvas, alphaAtFrame, fontLoaded: fontFace.status === "loaded" };
}

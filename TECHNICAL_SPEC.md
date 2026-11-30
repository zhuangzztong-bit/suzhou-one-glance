# Three.js 工程技术规范

## 工程入口与目录

以下节点是 Codex 实施后应能运行的项目入口。资料包自带的启动工具在 `scripts/`，文件用途见 README。

~~~text
Suzhou-Codex-Kit/
  AGENTS.md  MASTER_PROMPT.md  TIMELINE.json
  data/
    anchors.geojson
    sources.json
    osm/                        可直接读取的走廊 GeoJSON、查询和许可
  inputs/user-photos/           用户后续提供的原图
  scripts/                      安装、地图提取、导引曲、资料校验
  package.json                  实施时建立
  package-lock.json
  src/
    main.js                     同一 Three.js 场景和相机
    geo/                        OSM 投影、几何转换、LOD
    scenes/                     平江路、相门、湖西、连续街区
    camera/                     时间轴、相机轨迹、变焦、诊断
    render/                     四层渲染、描边、反射、合成
    assets/                     自制资产、可分发资源和许可证
  tools/
    render.mjs                  Chromium 离线逐帧导出
    check.mjs                   帧、PTS、音画、相机与复现检查
  work/
    osm/                        原始 OSM、局部提取和校验
    browser/                    Chromium 下载位置
    frames/                     frame_0000.png … frame_0899.png
    preview/                    草模、全长预览
  output/
    score.wav
    suzhou-one-glance.mp4
  reports/
    acceptance.md
    credits.md
    assets.csv
    camera.json                 所有帧的姿态、FOV、测点与净空
    stills/                     关键帧
~~~

安装工具和版本见 [SKILL_SETUP.md](SKILL_SETUP.md)。实现 `npm run dev`、`npm run stills`、`npm run preview`、`npm run score`、`npm run render`、`npm run check`。预览 1080×540，60 fps，时序与成片一致。锁定实际使用的依赖并提交 lockfile。浏览器本地加载模型、字形和模块。

## 城市、地标与水

- 世界使用米和 `X=东、Y=上、Z=南`。真实路水及地标只投影一次。以 `data/anchors.geojson` 作初始值，使用 `GEOGRAPHY.md` 复核原始几何和节点。粗模、细模、碰撞体共享同一基准与变换，街区衔接在世界坐标中完成。
- P 桥和 X 门用有真实厚度的网格。桥与门洞用 Shape/Extrude、分块建模或等价方法保留实际空腔。桥洞厚度、石拱与城墙砖缝的尺度靠实景校准。扫过路径至少检查相机碰撞球，控制点之间也要检查。
- G 按 footprint 与南北塔两组模型分层，塔腿、顶部连拱和底座各自有体量。先用 301.8 m 总高和景区给的 246 m 门洞高、68 m 跨度校对轮廓。再按两侧照片校准收分和可见裙房。对高度缺失的远楼用按区块登记的建筑层数推估，同时保留高度来源或估算状态。最终湖面保留实际岸线和码头位置。
- 近区地标和正对镜头的屋檐、窗格、反射精化。跨城段用 OSM 路水和连续低模建筑群。细节在视野外预载，使用按屏幕像素大小的 LOD 与着色淡变。地标的模型或投影变化要留给设计好的镜头动作。
- 河、护城河和湖按真实水体轮廓建面。主要可见水面优先用镜像相机的平面反射与裁剪面，按视角混合 Fresnel 和逐渐衰减的波纹，降分辨率只影响反射层。更远区域可以用低频程序反射。检测湖面镜像是否对岸、方向或灯光串位。

## 一镜到底与透视

相机由全局帧号得到绝对时间 `t=f/60`。把 `TIMELINE.json` 的参考锚点转成连续轨迹，再通过遮挡、角速度和投影测点修订。采用具有共用位置与速度的三次 Hermite 段或等价样条。自适应细分大曲率段并按物理弧长写速度曲线。旋转用连续 quaternion 和共用切向的平滑目标混合，跨越 ±180° 时保持相邻四元数同半球。整体地平线平稳，允许视角缓慢俯仰。

令 `d=dot(target-cameraPosition, cameraForward)` 为沿视线的目标深度。固定透视主体的投影高度时，用半高 `K` 计算：

~~~js
camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(K / d));
camera.updateProjectionMatrix();
~~~

在 `d>near` 的有效范围使用该关系。固定主体高度约束只在两个变焦区间启用，区间边缘以连续的焦角和导数衔接。采样并验证屏幕空间测点，防止高度差、俯仰和透视边缘变化使理论比例失准。第三段允许主体屏占比适度变化，目标是同时得到轴向与横向视差。

| 效果 | 轨迹与镜头起点 | 实际检查 |
| --- | --- | --- |
| P 水巷展开 | 约 100 m 到 12 m，`K≈3.2 m`，约 3.7° 到 30° | 桥脚或拱顶投影稳定，两岸前景分开 |
| X 背景压缩 | 约 58 m 到 126 m，`K≈16 m`，约 31° 到 14.5° | 城楼近似等大，门后景物投影变大 |
| G 拱框揭示 | 约 1.48 km 到 400 m，约 16° 到 50°，随轨迹横移 | 门洞边线露出厚度，两层背景错位，随后湖上回看 |

全景可把远裁剪面初设为 6–9 km。贴水和过门洞时使用随轨迹平滑的近裁剪面，配合深度精度和去共面。遇到投影边缘误裁剪，检查碰撞球、near、反射裁剪面与 GLSL 深度重建是否一致。运动速度来自位置随时间的变化。宽幅画面留意双塔、垛口及桥脚靠近边缘的拉伸。

## 线稿管线与离线捕捉

以 `perspective-illusion` 的代码为参考与起点。`scramble_night.html` 用于快渲染钩子，`street_plus.html` 用于日景色面与构图。保留以下效果并适配项目尺寸。

1. 输出场景颜色、法线与可采样深度、纯色、太阳阴影遮罩。最终合成基于深度差分、法线与色边描墨，按距离降低内部线强度。
2. 阴影做成双色或三档明暗，世界空间排线随导数淡出。天空按世界方向绘制。发光窗面、牌匾、近水平水面分别控制其描边与阴影写入，保留可读性。
3. 明确适配 `#frame`、`window.READY`、`window.render(ms)`、`window.probe(ms)`、`window.setJitter(x,y)` 与 `window.renderMany(samples)`。`probe` 返回固定世界点的投影结果。确保标题字形、首批模型、纹理以及 shader 编译成功后才设置 `READY`。
4. Chromium 用回环随机端口加载，装好依赖后对静态数据渲染。捕捉 canvas 2160×1080，`deviceScaleFactor=1`，显式设 `camera.aspect=2`、render target 等比尺寸。预览可半尺寸。按 GPU 检测选择 WebGL2 可用后端。
5. 帧 `0…899` 各自独立渲染。相同资产、种子和时间下可逆序取帧。使用 4 次抖动采样起步，速度或细节需要时再提高到 8–16 次。快动作可采用约 0.4–0.65 帧等效快门，保持落点可辨。首尾的快门超界采样钳制到合法时间。记录单帧耗时、失败帧和浏览器异常。首次运行抽测 `f0`、`f120`、`f540`、`f750`、`f899`，再渲染全长半尺寸预览。
6. 以逐帧 PNG 为默认可重启输出。每条渲染记录带版本、依赖和输入摘要。复跑只复用同版本、尺寸正确、可以打开且索引一致的帧。最终核对 900 张都出自同一版本，再编码。中间输出独立存放于 `work/`。

参考接口文档。[Three.js PerspectiveCamera](https://threejs.org/docs/index.html#PerspectiveCamera) · [Playwright 浏览器安装](https://playwright.dev/docs/browsers)

## 成片编码

输入 `frame_0000.png` 对应片首时刻 `t=0`。生成输出前以验收脚本确认连续 900 帧且各帧 2160×1080。以下命令从项目根目录运行。

~~~powershell
ffmpeg -hide_banner -n -framerate 60 -start_number 0 -i "work/frames/frame_%04d.png" -i "output/score.wav" -map 0:v:0 -map 1:a:0 -vf "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setsar=1" -c:v libx264 -preset slow -crf 16 -r 60 -fps_mode cfr -frames:v 900 -c:a aac -b:a 256k -ar 48000 -ac 2 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -t 15 -movflags +faststart "output/suzhou-one-glance.part.mp4"
~~~

编码后按 [ACCEPTANCE.md](ACCEPTANCE.md) 检查可解码性、真实 PTS、色彩、音轨和片尾。通过后把中间 MP4 改为交付名。H.264 和 AAC 使用原生宽高与时序。以实际编码帧复查颜色与标题描边。[FFmpeg image2 与编码参数](https://ffmpeg.org/ffmpeg-formats.html#image2-1) · [FFprobe](https://ffmpeg.org/ffprobe.html)

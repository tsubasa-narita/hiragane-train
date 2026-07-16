# ビジュアル資産台帳

更新日: 2026-07-14
対象: 背景、追加車両、スタンプ、切符、日替わり秘密電車

## 制作・検証方針

- ラスター画像はすべて **built-in imagegen（既定モード）** で、1資産につき1回ずつ個別生成した。
- 各生成結果を原寸で目視し、構図、車両/UI用余白、対象の欠損、文字・ロゴ・透かしの混入、スタイル統一を確認した。8点とも初回結果が採用基準を満たしたため再生成なし。
- 背景は生成PNGを保持し、1280×720pxのWebPへ変換した（quality 78、effort 6、smart subsampling）。
- 車両はbuilt-in imagegenで単色クロマキー背景に生成し、ローカルで色優位度に基づくsoft matte・despill相当処理、透明領域のトリミング、1200×800pxへの余白再配置を行い、alpha WebPへ変換した（quality 84、alpha quality 100、effort 6）。
- 車両の最終WebPはalpha channelあり、四隅が完全透明、車体がキャンバス内に収まり、目視で大きな色かぶり・輪郭欠損がないことを確認した。
- スタンプと切符は生成AIを使わず、再現性と拡張性を優先したコードネイティブSVG。外部フォント、外部画像、公式ロゴ、商標、文字列を含まない（`title`はアクセシビリティ用メタデータ）。

## ラスター資産一覧

| ID | 生成モード | 元ファイル | 元寸法 | 元容量 | 最終ファイル | 最終寸法 | 最終容量 | 目視確認 |
|---|---|---|---:|---:|---|---:|---:|---|
| seaside | built-in imagegen / generate | `assets/scenes/source/seaside-bridge.png` | 1672×941 | 1,651,456 bytes | `assets/scenes/seaside-bridge.webp` | 1280×720 | 55,996 bytes | 採用 |
| mountain | built-in imagegen / generate | `assets/scenes/source/mountain-tunnel.png` | 1672×941 | 2,064,214 bytes | `assets/scenes/mountain-tunnel.webp` | 1280×720 | 96,912 bytes | 採用 |
| country | built-in imagegen / generate | `assets/scenes/source/countryside-station.png` | 1672×941 | 2,084,896 bytes | `assets/scenes/countryside-station.webp` | 1280×720 | 104,410 bytes | 採用 |
| city | built-in imagegen / generate | `assets/scenes/source/city-viaduct.png` | 1672×941 | 1,636,241 bytes | `assets/scenes/city-viaduct.webp` | 1280×720 | 63,726 bytes | 採用 |
| snow | built-in imagegen / generate | `assets/scenes/source/snow-country.png` | 1672×941 | 1,863,702 bytes | `assets/scenes/snow-country.webp` | 1280×720 | 63,334 bytes | 採用 |
| sunset | built-in imagegen / generate | `assets/scenes/source/sunset-stars.png` | 1672×941 | 1,719,803 bytes | `assets/scenes/sunset-stars.webp` | 1280×720 | 50,434 bytes | 採用 |
| n700s | built-in imagegen / generate + green chroma key | `assets/trains/source/n700s-chroma.png` | 1672×941 | 1,210,404 bytes | `assets/trains/n700s.webp` | 1200×800 | 39,666 bytes | 採用・alpha確認 |
| kagayaki | built-in imagegen / generate + magenta chroma key | `assets/trains/source/kagayaki-chroma.png` | 1672×941 | 1,406,584 bytes | `assets/trains/kagayaki.webp` | 1200×800 | 61,428 bytes | 採用・alpha確認 |

最終WebP合計: **535,906 bytes**（約523.3 KiB）。生成元PNGは編集・再最適化用であり、ランタイムからは参照しない。

## 生成プロンプト

以下はbuilt-in imagegenへ渡した最終プロンプトの全文。再生成は実施していない。

### seaside — 海辺と橋

```text
Use case: stylized-concept
Asset type: preschool mobile learning game environment background
Primary request: a cheerful Japanese seaside railway landscape with a graceful bridge crossing bright blue water
Scene/backdrop: sunny coast, gentle turquoise sea, rounded green islands, a small white lighthouse, soft clouds; one clean railway bridge crossing the lower third
Subject: environment only, with the track and bridge kept visually simple so a train cutout can be overlaid later
Style/medium: premium soft 3D children's animation render, rounded toy-like forms, polished but gentle, matching a high-quality preschool train game
Composition/framing: wide 16:9 landscape, eye-level three-quarter view; clear open space across the lower middle for an overlaid train and uncluttered sky in the upper third for UI
Lighting/mood: bright soft morning light, joyful and calm
Color palette: aqua blue, sky blue, fresh green, warm cream, small coral accents
Materials/textures: smooth matte clay-like surfaces, subtle depth, soft ambient shadows
Constraints: environment background only; no train, no people, no animals, no text, no letters, no numerals, no signs, no logos, no trademarks, no watermark; no cropped focal objects; keep important details away from screen edges
Avoid: photorealism, harsh contrast, visual clutter, ominous weather, excessive tiny detail
```

### mountain — 山とトンネル

```text
Use case: stylized-concept
Asset type: preschool mobile learning game environment background
Primary request: a cheerful Japanese mountain railway landscape with a friendly rounded tunnel entrance
Scene/backdrop: layered green mountains, cedar trees and broadleaf trees, tiny wildflowers, soft clouds; a single railway track emerges from a stone tunnel and continues horizontally across the lower third
Subject: environment only, with the track and tunnel visually simple so a train cutout can be overlaid later
Style/medium: premium soft 3D children's animation render, rounded toy-like forms, polished but gentle, matching a high-quality preschool train game
Composition/framing: wide 16:9 landscape, eye-level three-quarter view; clear open rail area across the lower middle for an overlaid train and uncluttered upper sky for UI
Lighting/mood: fresh sunny late-morning light, adventurous yet safe and cozy
Color palette: leafy green, moss green, sky blue, warm gray stone, small yellow flower accents
Materials/textures: smooth matte clay-like surfaces, subtle depth, soft ambient shadows
Constraints: environment background only; no train, no people, no animals, no text, no letters, no numerals, no signs, no logos, no trademarks, no watermark; no cropped focal objects; keep important details away from screen edges
Avoid: dark tunnel horror, photorealism, harsh contrast, visual clutter, excessive tiny detail
```

### country — 田園と小さな駅

```text
Use case: stylized-concept
Asset type: preschool mobile learning game environment background
Primary request: a warm Japanese countryside railway landscape with rice fields and a tiny welcoming station
Scene/backdrop: patchwork green rice paddies, rounded hills, a few small farmhouses, wildflowers, clear sky; a simple open-air rural platform beside one horizontal railway track in the lower third
Subject: environment only, with the station set slightly back and the track area clear so a train cutout can be overlaid later
Style/medium: premium soft 3D children's animation render, rounded toy-like forms, polished but gentle, matching a high-quality preschool train game
Composition/framing: wide 16:9 landscape, eye-level three-quarter view; clear open space across the lower middle for an overlaid train and uncluttered upper sky for UI
Lighting/mood: warm bright midday light, peaceful, friendly, summery
Color palette: fresh rice green, golden yellow-green, sky blue, warm wood and cream
Materials/textures: smooth matte clay-like surfaces, subtle depth, soft ambient shadows
Constraints: environment background only; no train, no people, no animals, no readable station sign, no text, no letters, no numerals, no logos, no trademarks, no watermark; no cropped focal objects; keep important details away from screen edges
Avoid: photorealism, harsh contrast, visual clutter, complex overhead wires, excessive tiny detail
```

### city — 都会と高架線

```text
Use case: stylized-concept
Asset type: preschool mobile learning game environment background
Primary request: a bright friendly Japanese city railway landscape with an elevated railway
Scene/backdrop: rounded modern buildings in varied heights, rooftop greenery, tidy streets far below, a few soft clouds; one clean elevated rail viaduct running horizontally across the lower third
Subject: environment only, with the elevated track kept simple and clear so a train cutout can be overlaid later
Style/medium: premium soft 3D children's animation render, rounded toy-like forms, polished but gentle, matching a high-quality preschool train game
Composition/framing: wide 16:9 landscape, eye-level three-quarter view from track height; clear open space along the elevated rail for an overlaid train and uncluttered upper sky for UI
Lighting/mood: clear bright afternoon, lively and safe
Color palette: sky blue, warm white, soft gray, mint green, restrained coral and yellow accents
Materials/textures: smooth matte clay-like architecture, subtle glass highlights, soft ambient shadows
Constraints: environment background only; no train, no people, no cars in the foreground, no readable billboards or signs, no text, no letters, no numerals, no logos, no trademarks, no watermark; no cropped focal objects; keep important details away from screen edges
Avoid: photorealism, cyberpunk, busy signage, dense traffic, harsh contrast, visual clutter, excessive tiny detail
```

### snow — 雪景色

```text
Use case: stylized-concept
Asset type: preschool mobile learning game environment background
Primary request: a magical but gentle Japanese winter railway landscape covered in fresh snow
Scene/backdrop: rounded snow-covered hills, evergreen trees with soft snow caps, a frozen stream with a small bridge in the distance, pale blue sky with tiny drifting snowflakes; one clear horizontal railway track across the lower third
Subject: environment only, with the track kept mostly clear of snow so a train cutout can be overlaid later
Style/medium: premium soft 3D children's animation render, rounded toy-like forms, polished but gentle, matching a high-quality preschool train game
Composition/framing: wide 16:9 landscape, eye-level three-quarter view; clear open space across the lower middle for an overlaid train and uncluttered upper sky for UI
Lighting/mood: luminous winter morning, cozy, quiet, safe and sparkling
Color palette: powder blue, snowy white, pine green, lavender shadows, small warm peach highlights
Materials/textures: smooth matte clay-like snow, soft fluffy forms, subtle depth and ambient shadows
Constraints: environment background only; no train, no people, no animals, no text, no letters, no numerals, no signs, no logos, no trademarks, no watermark; no cropped focal objects; keep important details away from screen edges
Avoid: blizzard, darkness, photorealism, harsh contrast, slippery-looking foreground clutter, excessive tiny detail
```

### sunset — 夕方から星空

```text
Use case: stylized-concept
Asset type: preschool mobile learning game environment background
Primary request: a dreamy Japanese railway landscape transitioning from warm sunset to a gentle starry evening
Scene/backdrop: rounded hills and a quiet river, a few silhouetted but friendly trees, soft glowing horizon, first stars and a small crescent moon; one clean horizontal railway track across the lower third
Subject: environment only, with the track kept visually simple so a train cutout can be overlaid later
Style/medium: premium soft 3D children's animation render, rounded toy-like forms, polished but gentle, matching a high-quality preschool train game
Composition/framing: wide 16:9 landscape, eye-level three-quarter view; clear open space across the lower middle for an overlaid train and broad uncluttered gradient sky for UI
Lighting/mood: cozy golden-hour glow gradually becoming calm starlight; magical, reassuring, never dark
Color palette: peach, apricot, lavender, dusky blue, deep soft indigo, warm golden highlights
Materials/textures: smooth matte clay-like surfaces, subtle depth, soft ambient glow and shadows
Constraints: environment background only; no train, no people, no animals, no text, no letters, no numerals, no signs, no logos, no trademarks, no watermark; no cropped focal objects; keep important details away from screen edges
Avoid: black night, scary mood, photorealism, harsh contrast, visual clutter, excessive stars or tiny detail
```

### n700s — N700Sモチーフ

```text
Use case: stylized-concept
Asset type: transparent train cutout for a preschool mobile learning game
Primary request: an original child-friendly soft 3D bullet train character clearly inspired by the recognizable N700S Shinkansen silhouette
Scene/backdrop: perfectly flat solid #00ff00 chroma-key background for local background removal; one uniform color with no shadows, gradients, texture, reflections, floor plane, or lighting variation
Subject: a single complete white high-speed train with an elegant long low aerodynamic nose, deep navy-blue side stripe, dark rounded windshield, tiny friendly smiling eyes subtly integrated in the windshield, realistic rows of small dark windows and simple doors; no official markings
Style/medium: premium soft 3D children's animation render, smooth rounded toy-like forms with believable train proportions, matching existing cheerful preschool train cutouts
Composition/framing: wide 16:9 canvas, train centered and fully visible from a front three-quarter angle, nose pointing toward the lower right, tail extending toward the upper left; generous transparent-safe padding on every side; strong clean silhouette
Lighting/mood: soft bright studio lighting on the train only, welcoming and calm
Color palette: pearl white body, deep navy-blue stripe, charcoal windshield, subtle light-gray undercarriage; do not use green in the subject
Materials/textures: smooth satin-painted metal, soft controlled highlights, simplified clean details
Constraints: exactly one train; no track, no ground, no cast shadow, no contact shadow, no reflection; no text, no letters, no numerals, no logos, no trademarks, no official emblems, no watermark; background must remain exact flat #00ff00 and subject must be fully separated from it with crisp edges
Avoid: photorealism, extra cars detached from the train, cropped nose or tail, exaggerated face, human mouth, hands, scenery, motion blur
```

### kagayaki — E7系かがやきモチーフ

```text
Use case: stylized-concept
Asset type: transparent train cutout for a preschool mobile learning game
Primary request: an original child-friendly soft 3D bullet train character clearly inspired by the recognizable E7-series Kagayaki Shinkansen silhouette
Scene/backdrop: perfectly flat solid #ff00ff chroma-key background for local background removal; one uniform color with no shadows, gradients, texture, reflections, floor plane, or lighting variation
Subject: a single complete high-speed train with a long elegant blue nose and roof, ivory-white lower body, a refined copper-gold stripe separating the colors, dark rounded windshield, tiny friendly smiling eyes subtly integrated in the windshield, realistic rows of small dark windows and simple doors; no official markings
Style/medium: premium soft 3D children's animation render, smooth rounded toy-like forms with believable train proportions, matching existing cheerful preschool train cutouts
Composition/framing: wide 16:9 canvas, train centered and fully visible from a front three-quarter angle, nose pointing toward the lower right, tail extending toward the upper left; generous transparent-safe padding on every side; strong clean silhouette
Lighting/mood: soft bright studio lighting on the train only, welcoming and calm
Color palette: rich cobalt-blue upper body, ivory white lower body, warm copper-gold stripe, charcoal windshield, subtle gray undercarriage; do not use magenta or hot pink in the subject
Materials/textures: smooth satin-painted metal, soft controlled highlights, simplified clean details
Constraints: exactly one train; no track, no ground, no cast shadow, no contact shadow, no reflection; no text, no letters, no numerals, no logos, no trademarks, no official emblems, no watermark; background must remain exact flat #ff00ff and subject must be fully separated from it with crisp edges
Avoid: photorealism, extra cars detached from the train, cropped nose or tail, exaggerated face, human mouth, hands, scenery, motion blur
```

## コードネイティブSVG

生成モード: **deterministic SVG / hand-authored code**。元ファイルと最終ファイルは同一。全スタンプは256×256 viewBox、全切符は360×180 viewBox。

| 種別 | ID | ファイル | viewBox | 容量 |
|---|---|---|---:|---:|
| stamp | seaside | `assets/stamps/seaside.svg` | 256×256 | 1,109 bytes |
| stamp | mountain | `assets/stamps/mountain.svg` | 256×256 | 939 bytes |
| stamp | country | `assets/stamps/country.svg` | 256×256 | 1,017 bytes |
| stamp | city | `assets/stamps/city.svg` | 256×256 | 990 bytes |
| stamp | snow | `assets/stamps/snow.svg` | 256×256 | 976 bytes |
| stamp | sunset | `assets/stamps/sunset.svg` | 256×256 | 997 bytes |
| ticket | seaside | `assets/tickets/seaside.svg` | 360×180 | 1,250 bytes |
| ticket | mountain | `assets/tickets/mountain.svg` | 360×180 | 1,234 bytes |
| ticket | country | `assets/tickets/country.svg` | 360×180 | 1,333 bytes |
| ticket | city | `assets/tickets/city.svg` | 360×180 | 1,290 bytes |
| ticket | snow | `assets/tickets/snow.svg` | 360×180 | 1,244 bytes |
| ticket | sunset | `assets/tickets/sunset.svg` | 360×180 | 1,371 bytes |

SVG制作仕様: `viewBox`内で完結する単一テーマ図案、太い輪郭、高コントラスト、透明外周、外部依存なし、文字・ロゴ・透かしなし、幼児向けの丸い形。切符は左右の半円切欠きとミシン目を共通形状とし、路線テーマ別の配色・図案を適用する。報酬の色ID（blue / orange / green / pink）は、同色のseaside / sunset / mountain / snowへ決定論的に割り当てる。

## v2.1 日替わり秘密電車

built-in imagegenで4枚を個別生成し、1280×720px・WebP quality 88へ変換した。アプリ内で4分割表示するため、主役を中央寄りに配置し、文字・数字・ロゴ・透かしを禁止した。最終ファイルは目視と390×844px／320×568pxの実画面表示で確認済み。

| ID | 最終ファイル | 最終寸法 | 最終容量 |
|---|---|---:|---:|
| moonlight-coast | `assets/daily/moonlight-coast.webp` | 1280×720 | 95,262 bytes |
| firefly-forest | `assets/daily/firefly-forest.webp` | 1280×720 | 140,070 bytes |
| aurora-snow | `assets/daily/aurora-snow.webp` | 1280×720 | 103,330 bytes |
| starlight-station | `assets/daily/starlight-station.webp` | 1280×720 | 121,242 bytes |

共通最終プロンプト仕様:

```text
Use case: illustration-story
Asset type: daily mystery reward card for a Japanese preschool hiragana learning mobile app
Primary request: one original non-branded children's train in a magical bedtime railway scene
Style/medium: premium polished 3D children's picture-book illustration, soft rounded forms, realistic toy-like materials
Composition/framing: 16:9 landscape, train centered with generous padding on all sides, strong four-tile puzzle composition, no important detail at the extreme edges
Lighting/mood: reassuring magical bedtime glow, peaceful and exciting
Constraints: no text, no letters, no numbers, no logos, no trademarked train design, no watermark, suitable for a three-year-old, clean uncluttered scene
```

各画像の主題は、月夜の海辺を走るミントグリーン列車、ほたるの森を走るコーラルレッド列車、オーロラの雪駅に着く黄色い検測列車、星見駅に着く白と空色の夜行列車。背景・配色・光源は各主題に合わせて個別指定した。

## ランタイム参照

`src/data/visual-assets.js` が以下を公開する。

- `SCENE_ASSETS`, `SCENE_BY_ID`, `getSceneAsset()`
- `TRAIN_VISUAL_ASSETS`, `TRAIN_VISUAL_BY_ID`, `getTrainVisual()`
- `STAMP_ASSETS`, `STAMP_BY_THEME`, `getStampAsset()`
- `TICKET_ASSETS`, `TICKET_BY_THEME`, `TICKET_COLOR_FALLBACKS`, `getTicketAsset()`
- `DAILY_SURPRISES`, `DAILY_SURPRISE_BY_ID`, `getDailySurprise()`（`src/data/daily-surprises.js`）

パスはGitHub Pagesのサブパスで扱えるよう、先頭スラッシュなしのプロジェクト相対形式に統一した。

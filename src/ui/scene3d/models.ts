/**
 * Model 3D CC0 của Kenney Nature Kit 2.1 (https://kenney.nl/assets/nature-kit), nằm ở public/models/kenney.
 * Đường dẫn phải viết đủ thành chuỗi: danh sách lưu sẵn của service worker (src/pwa/precache.ts) lần theo tên file
 * nhắc trong chunk Scene3D, nhờ vậy cảnh 3D chạy được khi mất mạng. Mỗi file có một dòng trong ASSETS.md.
 * File này không import gì để test đọc được trong Node.
 */
export const MODELS = {
  tree_default: '/models/kenney/tree_default.glb',
  tree_oak: '/models/kenney/tree_oak.glb',
  tree_fat: '/models/kenney/tree_fat.glb',
  tree_palmTall: '/models/kenney/tree_palmTall.glb',
  tree_palmBend: '/models/kenney/tree_palmBend.glb',
  tree_pineRoundA: '/models/kenney/tree_pineRoundA.glb',
  tree_pineTallA: '/models/kenney/tree_pineTallA.glb',
  crops_bambooStageA: '/models/kenney/crops_bambooStageA.glb',
  crops_bambooStageB: '/models/kenney/crops_bambooStageB.glb',
  plant_bush: '/models/kenney/plant_bush.glb',
  plant_bushLarge: '/models/kenney/plant_bushLarge.glb',
  grass: '/models/kenney/grass.glb',
  grass_large: '/models/kenney/grass_large.glb',
  plant_flatTall: '/models/kenney/plant_flatTall.glb',
  lily_large: '/models/kenney/lily_large.glb',
  lily_small: '/models/kenney/lily_small.glb',
  rock_largeA: '/models/kenney/rock_largeA.glb',
  rock_smallA: '/models/kenney/rock_smallA.glb',
  rock_tallA: '/models/kenney/rock_tallA.glb',
  stone_largeB: '/models/kenney/stone_largeB.glb',
  log: '/models/kenney/log.glb',
  stump_old: '/models/kenney/stump_old.glb',
} as const

export type ModelId = keyof typeof MODELS

/**
 * Thú có xương và hoạt hình (Idle, Walk, Eating) của Quaternius, Ultimate Animated Animal Pack (CC0,
 * https://quaternius.com/packs/ultimateanimatedanimals.html), đóng gói lại bằng scripts/gltf-repack.py.
 */
export const ANIMAL_MODELS = {
  buffalo: '/models/quaternius/Bull.glb',
  deer: '/models/quaternius/Deer.glb',
} as const

/**
 * Người (có xương, hoạt hình Idle, Walk, SitDown, Victory) của Quaternius, Ultimate Animated Character Pack (CC0,
 * https://quaternius.com/packs/ultimatedanimatedcharacter.html), đóng gói lại bằng scripts/gltf-repack.py.
 * Hàng xóm chọn model theo scene3d/people.ts; người chơi dùng `male`.
 */
export const CHARACTER_MODELS = {
  male: '/models/quaternius-characters/Casual_Male.glb',
  male2: '/models/quaternius-characters/Casual2_Male.glb',
  bald: '/models/quaternius-characters/Casual_Bald.glb',
  female: '/models/quaternius-characters/Casual_Female.glb',
} as const

export type CharacterId = keyof typeof CHARACTER_MODELS

/**
 * Đồ vật của Kenney (CC0): Furniture Kit (bàn), Food Kit (cốc, ly, ngô, bánh mì), Mini Shop (tủ bánh mì), Survival Kit
 * (xô, thùng, cá nhỏ). Bộ Food, Survival, Mini Shop gốc tô bằng ảnh bảng màu: scripts/glb-bake-colormap.py đổi sang
 * màu phẳng theo vật liệu `c_rrggbb`, để tô lại lúc chạy như cây cỏ. Quán nước (scene3d/stall.ts), đồ cạnh ghế người
 * chơi, món mua ở quán, cá nhỏ khi vớt lên.
 */
export const PROP_MODELS = {
  table: '/models/kenney-props/table.glb',
  display_bread: '/models/kenney-props/display-bread.glb',
  glass: '/models/kenney-props/glass.glb',
  cup_tea: '/models/kenney-props/cup-tea.glb',
  corn: '/models/kenney-props/corn.glb',
  baguette: '/models/kenney-props/loaf-baguette.glb',
  bucket: '/models/kenney-props/bucket.glb',
  box: '/models/kenney-props/box.glb',
  fish_small: '/models/kenney-props/fish.glb',
} as const

export type PropId = keyof typeof PROP_MODELS

/**
 * Cá của Quaternius, Animated Fish Pack (CC0, https://quaternius.com/packs/animatedfish.html): đổi từ .obj bằng
 * scripts/obj2glb.py, không xương, không hoạt hình (vẫy đuôi bằng shader, scene3d/fish3d.tsx). Đầu cá hướng +z.
 */
export const FISH_MODELS = {
  long: '/models/quaternius-fish/Fish1.glb',
  disc: '/models/quaternius-fish/Fish2.glb',
  deep: '/models/quaternius-fish/Fish3.glb',
} as const

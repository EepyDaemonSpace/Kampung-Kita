/**
 * Where light shows after dark: windows and lamps on each picture, as fractions of
 * its width and height. A building not listed here stays dark.
 */
export interface Light {
  x: number;
  y: number;
  kind: 'window' | 'lamp';
  /** A lamp's halo, as a multiple of its picture's width. */
  spread: number;
}

const win = (x: number, y: number): Light => ({ x, y, kind: 'window', spread: 0 });
const lamp = (x: number, y: number, spread: number): Light => ({ x, y, kind: 'lamp', spread });

export const LIGHTS: Record<string, Light[]> = {
  landmark_irigasi: [win(0.51, 0.29), win(0.17, 0.55)],
  landmark_pasar_besar: [win(0.47, 0.2), win(0.39, 0.58), win(0.63, 0.58)],
  landmark_balai_desa: [win(0.41, 0.53), win(0.64, 0.55), lamp(0.255, 0.63, 0.12)],
  landmark_gapura: [lamp(0.51, 0.54, 0.14), win(0.22, 0.63), win(0.53, 0.82)],
  landmark_alun_alun: [lamp(0.13, 0.45, 0.1), lamp(0.38, 0.43, 0.1), lamp(0.89, 0.45, 0.1), lamp(0.54, 0.68, 0.1)],
  landmark_stasiun: [win(0.352, 0.279), win(0.419, 0.279), win(0.309, 0.727), win(0.4, 0.722), win(0.49, 0.675), win(0.585, 0.598), win(0.682, 0.54), win(0.75, 0.48), lamp(0.555, 0.718, 0.1), lamp(0.734, 0.578, 0.1)],
  landmark_candi: [win(0.5, 0.5), lamp(0.29, 0.73, 0.12), lamp(0.7, 0.73, 0.12)],
  bldg_bakery: [win(0.605, 0.349), win(0.429, 0.508)],
  bldg_bengkel_bangunan: [win(0.513, 0.430), win(0.664, 0.336)],
  bldg_chicken_coop: [win(0.583, 0.362)],
  bldg_civic_hall: [win(0.345, 0.540), win(0.421, 0.536), win(0.605, 0.563)],
  bldg_cow_shed: [win(0.597, 0.322)],
  bldg_feed_mill: [win(0.517, 0.338), win(0.557, 0.448)],
  bldg_flour_mill: [win(0.595, 0.369), win(0.645, 0.337), win(0.355, 0.525)],
  bldg_food_workshop: [win(0.520, 0.418)],
  bldg_gardu: [win(0.540, 0.459), win(0.652, 0.508)],
  bldg_house_bali: [win(0.592, 0.502)],
  bldg_house_desa_1: [win(0.614, 0.507), win(0.425, 0.454)],
  bldg_house_desa_2: [win(0.345, 0.495), win(0.392, 0.503), win(0.645, 0.557)],
  bldg_house_desa_3: [win(0.408, 0.595), win(0.595, 0.554), win(0.661, 0.550)],
  bldg_house_lvl1: [win(0.450, 0.205), win(0.632, 0.525)],
  bldg_house_lvl2: [win(0.513, 0.452), win(0.589, 0.430), win(0.667, 0.376)],
  bldg_house_lvl3: [win(0.437, 0.354), win(0.608, 0.374), win(0.596, 0.543)],
  bldg_house_minang: [win(0.389, 0.442), win(0.470, 0.473), win(0.555, 0.469), win(0.632, 0.422)],
  bldg_house_toraja: [win(0.394, 0.485), win(0.613, 0.458)],
  bldg_kandang_anoa: [win(0.596, 0.396), win(0.536, 0.409)],
  bldg_kandang_jalak: [win(0.389, 0.515), win(0.606, 0.519), win(0.382, 0.696), win(0.614, 0.692)],
  bldg_kandang_komodo: [win(0.526, 0.296), win(0.636, 0.335)],
  bldg_kandang_orangutan: [win(0.596, 0.370)],
  bldg_kedai_minum: [win(0.421, 0.474), win(0.612, 0.481)],
  bldg_klinik: [win(0.596, 0.503), win(0.424, 0.449)],
  bldg_kolam_lele: [win(0.579, 0.197), win(0.582, 0.342), win(0.461, 0.328)],
  bldg_market_stall: [win(0.447, 0.250), win(0.595, 0.370)],
  bldg_menara_air: [win(0.566, 0.515)],
  bldg_pabrik_gula: [win(0.589, 0.397), win(0.529, 0.476)],
  bldg_pendopo: [win(0.408, 0.537), win(0.579, 0.537)],
  bldg_penebang: [win(0.401, 0.399)],
  bldg_pos_ronda: [win(0.589, 0.364)],
  bldg_posyandu: [win(0.605, 0.493), win(0.428, 0.457)],
  bldg_rice_field: [win(0.458, 0.177), win(0.524, 0.231), win(0.597, 0.379)],
  bldg_rice_mill: [win(0.596, 0.343)],
  bldg_rumah_lurah: [win(0.568, 0.583), win(0.467, 0.599), win(0.395, 0.550)],
  bldg_rumah_tempe: [win(0.593, 0.405), win(0.408, 0.416)],
  bldg_sekolah: [win(0.368, 0.521), win(0.466, 0.426), win(0.526, 0.383), win(0.576, 0.347), win(0.788, 0.488)],
  bldg_stasiun_kecil: [win(0.322, 0.588), win(0.591, 0.601), lamp(0.377, 0.707, 0.1), lamp(0.537, 0.602, 0.1), lamp(0.688, 0.492, 0.1), lamp(0.851, 0.412, 0.12), lamp(0.509, 0.886, 0.12)],
  bldg_snack_workshop: [win(0.524, 0.428)],
  bldg_storage: [win(0.596, 0.337), win(0.650, 0.309)],
  bldg_tambang: [win(0.549, 0.318), win(0.599, 0.345)],
  bldg_warung_lvl1: [win(0.421, 0.490), win(0.526, 0.510), win(0.697, 0.521)],
  up_dapur_jajanan: [win(0.355, 0.543), win(0.421, 0.573), win(0.625, 0.528)],
  up_dapur_keripik: [win(0.355, 0.474), win(0.592, 0.474), win(0.678, 0.402)],
  up_kedai_minum: [win(0.390, 0.535), win(0.604, 0.538)],
  up_pabrik_gula: [win(0.382, 0.527), win(0.513, 0.479), win(0.605, 0.566)],
  up_pabrik_pakan: [win(0.529, 0.493), win(0.605, 0.544)],
  up_penggilingan: [win(0.650, 0.325), win(0.579, 0.407), win(0.424, 0.539), win(0.595, 0.556)],
  up_rumah_tempe: [win(0.461, 0.270), win(0.537, 0.262), win(0.434, 0.498), win(0.536, 0.496), win(0.596, 0.449)],
  up_warung_masak: [win(0.408, 0.531), win(0.599, 0.547), lamp(0.5, 0.55, 0.3)],
  deco_lamp: [lamp(0.5, 0.32, 3)],
  deco_lantern: [lamp(0.5, 0.32, 3)],
};

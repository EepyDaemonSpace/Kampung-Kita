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
  bldg_house_lvl1: [win(0.50, 0.52), win(0.66, 0.52), win(0.37, 0.55)],
  bldg_house_lvl2: [win(0.42, 0.52), win(0.51, 0.47), win(0.59, 0.44), win(0.67, 0.36)],
  bldg_house_lvl3: [win(0.40, 0.36), win(0.60, 0.38), win(0.55, 0.55), win(0.43, 0.55)],
  bldg_house_desa_1: [win(0.50, 0.52), win(0.64, 0.51)],
  bldg_house_desa_2: [win(0.43, 0.50), win(0.49, 0.52), win(0.59, 0.56)],
  bldg_house_desa_3: [win(0.44, 0.55), win(0.62, 0.55), win(0.68, 0.36)],
  bldg_house_bali: [win(0.59, 0.50), win(0.44, 0.53)],
  bldg_house_minang: [win(0.41, 0.47), win(0.47, 0.50), win(0.62, 0.47), win(0.67, 0.45)],
  bldg_house_toraja: [win(0.39, 0.56), win(0.47, 0.58), win(0.62, 0.54)],
  bldg_warung_lvl1: [win(0.43, 0.50), win(0.53, 0.56), win(0.71, 0.54)],
  bldg_civic_hall: [win(0.36, 0.55), win(0.48, 0.56), win(0.58, 0.56)],
  bldg_pendopo: [win(0.39, 0.62), win(0.61, 0.62)],
  bldg_posyandu: [win(0.44, 0.50), win(0.61, 0.50)],
  bldg_sekolah: [win(0.24, 0.54), win(0.34, 0.47), win(0.43, 0.42), win(0.54, 0.36)],
  bldg_rice_mill: [win(0.60, 0.35), win(0.55, 0.42)],
  bldg_feed_mill: [win(0.52, 0.42), win(0.56, 0.39)],
  bldg_bakery: [win(0.60, 0.36), win(0.42, 0.51), win(0.50, 0.52)],
  bldg_snack_workshop: [win(0.57, 0.33), win(0.55, 0.49)],
  bldg_food_workshop: [win(0.43, 0.48), win(0.58, 0.38)],
  bldg_kedai_minum: [win(0.37, 0.52), win(0.63, 0.52)],
  bldg_pabrik_gula: [win(0.37, 0.53), win(0.60, 0.41), win(0.55, 0.50)],
  bldg_rumah_tempe: [win(0.45, 0.47), win(0.59, 0.44)],
  bldg_penebang: [win(0.45, 0.45), win(0.53, 0.47)],
  bldg_chicken_coop: [win(0.42, 0.41), win(0.57, 0.38)],
  bldg_cow_shed: [win(0.62, 0.31), win(0.47, 0.33)],
  bldg_pos_ronda: [lamp(0.43, 0.49, 0.5)],
  deco_lamp: [lamp(0.5, 0.32, 3)],
  deco_lantern: [lamp(0.5, 0.32, 3)],
  up_penggilingan: [win(0.47, 0.36), win(0.57, 0.34), win(0.43, 0.55)],
  up_pabrik_pakan: [win(0.55, 0.50), win(0.60, 0.36)],
  up_dapur_keripik: [win(0.40, 0.50), win(0.64, 0.45)],
  up_rumah_tempe: [win(0.46, 0.26), win(0.53, 0.26), win(0.53, 0.49)],
  up_pabrik_gula: [win(0.38, 0.52), win(0.62, 0.46), win(0.45, 0.52)],
  up_dapur_jajanan: [win(0.36, 0.52), win(0.43, 0.55), win(0.63, 0.55)],
  landmark_stasiun: [win(0.500, 0.209), win(0.390, 0.567), win(0.500, 0.627), win(0.600, 0.687)],
  landmark_candi: [win(0.500, 0.603)],
  up_warung_masak: [lamp(0.40, 0.62, 0.3), lamp(0.50, 0.55, 0.3), lamp(0.62, 0.62, 0.3)],
  up_kedai_minum: [lamp(0.41, 0.53, 0.3), lamp(0.65, 0.55, 0.3)],
};

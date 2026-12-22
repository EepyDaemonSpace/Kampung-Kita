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
  bldg_house_lvl1: [win(0.237, 0.542), win(0.520, 0.669), win(0.757, 0.447), win(0.725, 0.640)],
  bldg_house_lvl2: [win(0.770, 0.455), win(0.755, 0.640)],
  bldg_house_lvl3: [win(0.205, 0.434), win(0.475, 0.515), win(0.537, 0.692), win(0.708, 0.664)],
  bldg_house_desa_1: [win(0.380, 0.560), win(0.600, 0.650)],
  bldg_house_desa_2: [win(0.330, 0.600), win(0.560, 0.640)],
  bldg_house_desa_3: [win(0.450, 0.500), win(0.560, 0.600)],
  bldg_house_bali: [win(0.738, 0.680)],
  bldg_house_minang: [win(0.412, 0.716), win(0.570, 0.724), win(0.755, 0.737), win(0.868, 0.711)],
  bldg_house_toraja: [win(0.450, 0.754), win(0.565, 0.741), win(0.825, 0.442)],
  bldg_warung_lvl1: [win(0.300, 0.651), win(0.512, 0.720), win(0.825, 0.663)],
  bldg_civic_hall: [win(0.325, 0.664), win(0.550, 0.586), win(0.625, 0.667)],
  bldg_pendopo: [win(0.325, 0.686), win(0.580, 0.709)],
  bldg_posyandu: [win(0.200, 0.524), win(0.362, 0.567), win(0.738, 0.596)],
  bldg_sekolah: [win(0.175, 0.527), win(0.250, 0.563), win(0.350, 0.580), win(0.500, 0.527)],
  bldg_rice_mill: [win(0.688, 0.455), win(0.430, 0.576)],
  bldg_feed_mill: [win(0.165, 0.528), win(0.287, 0.516)],
  bldg_bakery: [win(0.290, 0.435), win(0.738, 0.479)],
  bldg_snack_workshop: [win(0.165, 0.500), win(0.230, 0.533), win(0.580, 0.440), win(0.640, 0.453)],
  bldg_food_workshop: [win(0.205, 0.538), win(0.380, 0.449)],
  bldg_kedai_minum: [win(0.180, 0.542), win(0.655, 0.508)],
  bldg_pabrik_gula: [win(0.190, 0.470), win(0.445, 0.415), win(0.695, 0.640)],
  bldg_rumah_tempe: [win(0.390, 0.443), win(0.615, 0.460)],
  bldg_penebang: [win(0.580, 0.590)],
  bldg_chicken_coop: [win(0.450, 0.457)],
  bldg_cow_shed: [win(0.240, 0.521), win(0.285, 0.549)],
  bldg_pos_ronda: [lamp(0.713, 0.477, 0.5)],
  deco_lamp: [lamp(0.5, 0.32, 3)],
  deco_lantern: [lamp(0.5, 0.32, 3)],
  up_penggilingan: [win(0.590, 0.428), win(0.655, 0.402), win(0.330, 0.519)],
  up_pabrik_pakan: [win(0.265, 0.553), win(0.302, 0.638)],
  up_dapur_keripik: [win(0.305, 0.461), win(0.845, 0.476)],
  up_rumah_tempe: [win(0.375, 0.401), win(0.600, 0.447), win(0.325, 0.652)],
  up_pabrik_gula: [win(0.438, 0.320), win(0.615, 0.433), win(0.300, 0.633)],
  up_dapur_jajanan: [win(0.290, 0.446), win(0.555, 0.743)],
  landmark_stasiun: [win(0.500, 0.209), win(0.390, 0.567), win(0.500, 0.627), win(0.600, 0.687)],
  landmark_candi: [win(0.500, 0.603)],
  up_warung_masak: [lamp(0.140, 0.520, 0.3), lamp(0.475, 0.679, 0.3), lamp(0.885, 0.545, 0.3)],
  up_kedai_minum: [lamp(0.890, 0.467, 0.3), lamp(0.550, 0.614, 0.3)],
};

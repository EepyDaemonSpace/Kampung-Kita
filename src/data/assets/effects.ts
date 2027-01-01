/**
 * What moves on each building picture: smoke from its chimney, ripples on its pond, the flag in its yard. Positions are
 * fractions of the picture's width and height, read from the painted picture itself.
 */
export type FxKind = 'smoke' | 'steam' | 'fire' | 'ripple' | 'glint' | 'butterfly' | 'leaf' | 'spray' | 'bird' | 'flag' | 'pole';

export interface Fx {
  kind: FxKind;
  x: number;
  y: number;
  /** The painted flag's box; only flags have one. */
  w?: number;
  h?: number;
}

const at = (kind: FxKind) => (x: number, y: number): Fx => ({ kind, x, y });
const [smoke, steam, fire, ripple, glint, butterfly, leaf, spray, bird] = (['smoke', 'steam', 'fire', 'ripple', 'glint', 'butterfly', 'leaf', 'spray', 'bird'] as const).map(at);
/** A flag on its own pole, standing at this spot. */
const pole = at('pole');
const flag = (x: number, y: number, w: number, h: number): Fx => ({ kind: 'flag', x, y, w, h });

export const EFFECTS: Record<string, Fx[]> = {
  landmark_irigasi: [glint(0.51, 0.01), ripple(0.5, 0.84), spray(0.61, 0.7), spray(0.32, 0.71), butterfly(0.72, 0.8), pole(0.12, 0.66), pole(0.9, 0.67)],
  landmark_pasar_besar: [glint(0.515, 0.01), smoke(0.34, 0.74), butterfly(0.76, 0.72), pole(0.17, 0.63), pole(0.85, 0.63)],
  landmark_balai_desa: [glint(0.52, 0.01), butterfly(0.79, 0.74), leaf(0.16, 0.55), pole(0.15, 0.63), pole(0.87, 0.65), bird(0.5, 0.14)],
  landmark_gapura: [glint(0.51, 0.03), glint(0.61, 0.075), butterfly(0.1, 0.66), butterfly(0.72, 0.71), pole(0.3, 0.72), pole(0.75, 0.76), bird(0.5, 0.16)],
  landmark_alun_alun: [ripple(0.66, 0.68), glint(0.66, 0.53), leaf(0.5, 0.09), butterfly(0.3, 0.72), pole(0.1, 0.55), pole(0.92, 0.56), spray(0.665, 0.53)],
  landmark_stasiun: [glint(0.39, 0.012), butterfly(0.9, 0.62), butterfly(0.45, 0.88), pole(0.2, 0.72), pole(0.67, 0.16), pole(0.94, 0.66)],
  landmark_jembatan: [pole(0.12, 0.33), pole(0.78, 0.76), butterfly(0.3, 0.6), bird(0.5, 0.2)],
  landmark_candi: [glint(0.5, 0.01), glint(0.19, 0.45), glint(0.73, 0.43), butterfly(0.65, 0.85), pole(0.15, 0.65), pole(0.88, 0.67), bird(0.5, 0.16), bird(0.5, 0.3)],
  bldg_bakery: [smoke(0.632, 0.038), smoke(0.318, 0.277), fire(0.243, 0.500)],
  bldg_bengkel_bangunan: [leaf(0.263, 0.112), glint(0.388, 0.481)],
  bldg_chicken_coop: [leaf(0.270, 0.132), butterfly(0.645, 0.636)],
  bldg_civic_hall: [flag(0.459, 0.586, 0.043, 0.066), glint(0.497, 0.029)],
  bldg_cow_shed: [leaf(0.309, 0.080), butterfly(0.803, 0.460)],
  bldg_feed_mill: [smoke(0.500, 0.023), leaf(0.750, 0.276)],
  bldg_flour_mill: [smoke(0.507, 0.015), steam(0.568, 0.625)],
  bldg_food_workshop: [steam(0.428, 0.456), steam(0.655, 0.366)],
  bldg_gardu: [glint(0.356, 0.018), glint(0.451, 0.066), butterfly(0.804, 0.574)],
  bldg_house_bali: [glint(0.504, 0.020), butterfly(0.322, 0.417)],
  bldg_house_desa_1: [flag(0.234, 0.521, 0.039, 0.092), butterfly(0.441, 0.716)],
  bldg_house_desa_2: [flag(0.463, 0.551, 0.047, 0.131), butterfly(0.724, 0.530)],
  bldg_house_desa_3: [flag(0.176, 0.456, 0.021, 0.109), fire(0.324, 0.488), fire(0.682, 0.355)],
  bldg_house_lvl1: [butterfly(0.303, 0.482), leaf(0.632, 0.123)],
  bldg_house_lvl2: [leaf(0.276, 0.118), fire(0.425, 0.477)],
  bldg_house_lvl3: [butterfly(0.526, 0.628), leaf(0.276, 0.354)],
  bldg_house_minang: [glint(0.491, 0.029), glint(0.704, 0.126), leaf(0.263, 0.388)],
  bldg_house_toraja: [glint(0.786, 0.015), leaf(0.783, 0.452)],
  bldg_kandang_anoa: [ripple(0.513, 0.606), ripple(0.612, 0.574), butterfly(0.803, 0.468)],
  bldg_kandang_jalak: [glint(0.501, 0.015), leaf(0.254, 0.346)],
  bldg_kandang_komodo: [leaf(0.776, 0.335), butterfly(0.355, 0.231)],
  bldg_kandang_orangutan: [leaf(0.224, 0.129), leaf(0.336, 0.215)],
  bldg_kedai_minum: [steam(0.632, 0.453), leaf(0.250, 0.299)],
  bldg_klinik: [butterfly(0.322, 0.454), leaf(0.750, 0.272)],
  bldg_kolam_lele: [ripple(0.368, 0.676), ripple(0.595, 0.614), ripple(0.476, 0.598)],
  bldg_market_stall: [butterfly(0.737, 0.486), leaf(0.316, 0.231)],
  bldg_menara_air: [ripple(0.379, 0.727), butterfly(0.585, 0.808)],
  bldg_pabrik_gula: [fire(0.316, 0.511), fire(0.376, 0.534), steam(0.333, 0.359), steam(0.395, 0.401), steam(0.658, 0.422)],
  bldg_pendopo: [glint(0.496, 0.029), butterfly(0.276, 0.625)],
  bldg_penebang: [leaf(0.289, 0.078), leaf(0.664, 0.111)],
  bldg_pos_ronda: [fire(0.432, 0.482), leaf(0.276, 0.089)],
  bldg_posyandu: [butterfly(0.480, 0.611), leaf(0.263, 0.113)],
  bldg_rice_field: [ripple(0.158, 0.544), ripple(0.395, 0.703), butterfly(0.224, 0.431)],
  bldg_rice_mill: [leaf(0.289, 0.108), butterfly(0.803, 0.412)],
  bldg_rumah_lurah: [flag(0.184, 0.397, 0.033, 0.090), glint(0.500, 0.029)],
  bldg_rumah_tempe: [steam(0.454, 0.499), steam(0.441, 0.378), leaf(0.224, 0.104)],
  bldg_sekolah: [flag(0.633, 0.156, 0.059, 0.090), butterfly(0.695, 0.560), leaf(0.192, 0.383)],
  bldg_stasiun_kecil: [flag(0.762, 0.168, 0.07, 0.11), butterfly(0.86, 0.58)],
  bldg_snack_workshop: [fire(0.651, 0.517), steam(0.651, 0.419)],
  bldg_storage: [leaf(0.316, 0.128), butterfly(0.224, 0.512)],
  bldg_tambang: [fire(0.428, 0.477), glint(0.434, 0.618), leaf(0.493, 0.068)],
  bldg_warung_lvl1: [leaf(0.276, 0.125), butterfly(0.750, 0.521)],
  up_dapur_jajanan: [fire(0.349, 0.549), fire(0.434, 0.559), smoke(0.441, 0.443), glint(0.504, 0.061)],
  up_dapur_keripik: [steam(0.441, 0.573), fire(0.447, 0.639), glint(0.507, 0.052)],
  up_kedai_minum: [glint(0.510, 0.048), steam(0.600, 0.573)],
  up_pabrik_gula: [smoke(0.497, 0.006), glint(0.497, 0.029)],
  up_pabrik_pakan: [glint(0.500, 0.031), glint(0.336, 0.277)],
  up_penggilingan: [glint(0.513, 0.031), butterfly(0.776, 0.473)],
  up_rumah_tempe: [glint(0.497, 0.030), fire(0.441, 0.457)],
  up_warung_masak: [steam(0.421, 0.620), steam(0.589, 0.634), steam(0.641, 0.591), fire(0.497, 0.563), glint(0.500, 0.039)],
};

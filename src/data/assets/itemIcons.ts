import { residentId, RESIDENTS } from '@/domain/orders/orders';

const files = import.meta.glob<string>('@/assets/gen/{icon,mat,portrait}_*.webp', { eager: true, import: 'default' });
const art = (name: string): string => Object.entries(files).find(([path]) => path.endsWith(`/${name}.webp`))?.[1] ?? '';
const icon = (item: string) => art(`icon_${item}`);
const own = (...items: string[]) => Object.fromEntries(items.map((id) => [id, icon(id)]));

/** Pictures of goods and materials, keyed by item id. */
export const ITEM_ICONS: Record<string, string> = {
  ...own(
    'kedelai', 'tebu', 'pisang', 'kelapa', 'kopi', 'lele', 'pelet', 'tempe', 'gula_merah', 'klepon',
    'keripik_pisang', 'pecel_lele', 'tempe_mendoan', 'gado_gado', 'tumpeng', 'nasi_goreng', 'es_kelapa', 'es_kopi_susu',
    'kopi_tubruk',
    // Release 2 and 3, placeholder art (tools/asset-pipeline/placeholders.py)
    'garam', 'kakao', 'sagu', 'bawang', 'kacang', 'kunyit', 'pandan', 'cengkeh', 'teh', 'sambal', 'ikan_asin',
    'bumbu_kacang', 'cokelat', 'kunyit_asam', 'papeda', 'bolu_cokelat', 'kue_pandan', 'teh_manis',
    'wedang_cengkeh', 'kopi_rempah', 'nasi_kuning', 'es_campur', 'tumpeng_agung', 'tiket',
  ),
  // the mine's digs show what they give
  galian_batu: art('mat_batu'),
  tempa_paku: art('mat_paku'),
  bakar_genteng: art('mat_genteng'),
  gergaji_papan: art('mat_papan'),
  // the builders' workshop shows what it makes
  potong_papan: art('mat_papan'),
  serut_paku: art('mat_paku'),
  bakar_genteng_batu: art('mat_genteng'),
  tempa_parang: art('mat_parang'),
  padi: icon('rice'),
  beras: icon('packaged_rice'),
  jagung: icon('corn'),
  singkong: icon('cassava'),
  cabai: icon('chili'),
  telur: icon('eggs'),
  susu: icon('milk'),
  pakan_ayam: icon('animal_feed'),
  pakan_sapi: icon('animal_feed'),
  keripik_singkong: icon('cassava_chips'),
  keripik_pedas: icon('cassava_chips'),
  tepung_beras: icon('flour'),
  roti: icon('bread'),
  ...Object.fromEntries(['cangkul', 'parang', 'patok', 'paku', 'papan', 'genteng', 'kayu', 'bambu', 'batu'].map((id) => [id, art(`mat_${id}`)])),
};

/** Each neighbour's face, keyed by `residentId`. */
export const PORTRAITS: Record<string, string> = Object.fromEntries(
  RESIDENTS.map((name) => [residentId(name), art(`portrait_${residentId(name)}`)]),
);

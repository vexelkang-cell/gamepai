import type { ColorGroup, TileDef, AvatarId } from './types';

export const PASS_START_REWARD = 2_000_000;
export const JAIL_BAIL_AMOUNT = 500_000;
export const JAIL_TILE_ID = 10;
export const GO_TO_JAIL_TILE_ID = 30;
export const FREE_PARKING_TILE_ID = 20;

export const COLOR_GROUP_HEX: Record<ColorGroup, string> = {
  brown: '#7c4d32',
  lightblue: '#3ea8d4',
  pink: '#c84d89',
  orange: '#e07b29',
  red: '#cf3832',
  yellow: '#d8aa1d',
  green: '#1e8c57',
  darkblue: '#1e428c',
};

export const COLOR_GROUP_LABEL: Record<ColorGroup, string> = {
  brown: 'Sumatera',
  lightblue: 'Jawa Timur',
  pink: 'Kalimantan',
  orange: 'Sulawesi & Timur',
  red: 'Jawa Tengah & DIY',
  yellow: 'Barat & Utara',
  green: 'Bali & Nusa',
  darkblue: 'Metropolitan',
};

export const PLAYER_COLORS = [
  { name: 'Merah Saga', hex: '#d13c34' },
  { name: 'Biru Laut', hex: '#2364aa' },
  { name: 'Zamrud', hex: '#188663' },
  { name: 'Emas Kunyit', hex: '#d49a20' },
  { name: 'Ungu Anggrek', hex: '#7c47a3' },
  { name: 'Oranye Senja', hex: '#de6b27' },
];

export const AVATAR_OPTIONS: { id: AvatarId; label: string; desc: string }[] = [
  { id: 'garuda', label: 'Garuda', desc: 'Pion Sayap Emas' },
  { id: 'komodo', label: 'Komodo', desc: 'Pion Naga Nusa' },
  { id: 'orangutan', label: 'Orangutan', desc: 'Pion Rimba Kalimantan' },
  { id: 'wayang', label: 'Gunungan', desc: 'Pion Wayang Jawa' },
  { id: 'becak', label: 'Becak', desc: 'Pion Roda Kota' },
  { id: 'perahu', label: 'Pinisi', desc: 'Pion Layar Nusantara' },
];

export function formatRupiah(amount: number): string {
  const negative = amount < 0;
  const abs = Math.round(Math.abs(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}Rp${formatted}`;
}

export function formatRupiahShort(amount: number): string {
  const negative = amount < 0;
  const abs = Math.abs(amount);
  let out: string;
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    out = `${Number.isInteger(val) ? val : val.toFixed(1).replace('.', ',')}jt`;
  } else if (abs >= 1_000) {
    out = `${Math.round(abs / 1_000)}rb`;
  } else {
    out = `${Math.round(abs)}`;
  }
  return `${negative ? '-' : ''}Rp${out}`;
}

/**
 * 40-tile classic Monopoly layout themed entirely across Indonesia.
 * All 20 requested cities are included + Banda Aceh & Labuan Bajo to form 8 balanced color groups.
 */
export const BOARD_TILES: TileDef[] = [
  // Side 0: Bottom row (0 -> 10, right to left in classic isometric view)
  {
    id: 0,
    name: 'MULAI',
    shortName: 'MULAI',
    type: 'start',
    description: 'Lewati atau berhenti di sini untuk menerima Rp2.000.000.',
  },
  {
    id: 1,
    name: 'Palembang',
    shortName: 'Palembang',
    type: 'city',
    region: 'Sumatera Selatan',
    group: 'brown',
    colorHex: COLOR_GROUP_HEX.brown,
    price: 600_000,
    rents: [40_000, 180_000, 450_000, 1_100_000, 1_800_000, 2_500_000],
    houseCost: 500_000,
    landmark: 'ampera',
  },
  {
    id: 2,
    name: 'Dana Umum',
    shortName: 'Dana Umum',
    type: 'community',
    description: 'Ambil satu kartu Dana Umum Nusantara.',
  },
  {
    id: 3,
    name: 'Padang',
    shortName: 'Padang',
    type: 'city',
    region: 'Sumatera Barat',
    group: 'brown',
    colorHex: COLOR_GROUP_HEX.brown,
    price: 600_000,
    rents: [50_000, 220_000, 600_000, 1_400_000, 2_400_000, 3_600_000],
    houseCost: 500_000,
    landmark: 'rumahgadang',
  },
  {
    id: 4,
    name: 'Pajak Penghasilan',
    shortName: 'Pajak',
    type: 'tax',
    taxAmount: 2_000_000,
    description: 'Setor pajak penghasilan negara Rp2.000.000.',
  },
  {
    id: 5,
    name: 'Stasiun Gambir',
    shortName: 'St. Gambir',
    type: 'transit',
    transitSubtype: 'station',
    price: 2_000_000,
    description: 'Tarif sewa naik sesuai jumlah stasiun, pelabuhan & bandara milikmu.',
  },
  {
    id: 6,
    name: 'Jombang',
    shortName: 'Jombang',
    type: 'city',
    region: 'Jawa Timur',
    group: 'lightblue',
    colorHex: COLOR_GROUP_HEX.lightblue,
    price: 1_000_000,
    rents: [70_000, 300_000, 850_000, 2_200_000, 3_500_000, 4_800_000],
    houseCost: 500_000,
    landmark: 'pendopo',
  },
  {
    id: 7,
    name: 'Kesempatan',
    shortName: 'Kesempatan',
    type: 'chance',
    description: 'Ambil satu kartu Kesempatan Nusantara.',
  },
  {
    id: 8,
    name: 'Kediri',
    shortName: 'Kediri',
    type: 'city',
    region: 'Jawa Timur',
    group: 'lightblue',
    colorHex: COLOR_GROUP_HEX.lightblue,
    price: 1_000_000,
    rents: [70_000, 320_000, 900_000, 2_400_000, 3_800_000, 5_000_000],
    houseCost: 500_000,
    landmark: 'pendopo',
  },
  {
    id: 9,
    name: 'Malang',
    shortName: 'Malang',
    type: 'city',
    region: 'Jawa Timur',
    group: 'lightblue',
    colorHex: COLOR_GROUP_HEX.lightblue,
    price: 1_200_000,
    rents: [90_000, 400_000, 1_000_000, 2_700_000, 4_200_000, 5_600_000],
    houseCost: 500_000,
    landmark: 'balai',
  },

  // Corner 10: Jail
  {
    id: 10,
    name: 'PENJARA',
    shortName: 'PENJARA',
    type: 'jail',
    description: 'Hanya berkunjung, atau bebas dengan angka kembar / Rp500.000 / kartu.',
  },

  // Side 1: Left row (11 -> 19)
  {
    id: 11,
    name: 'Pontianak',
    shortName: 'Pontianak',
    type: 'city',
    region: 'Kalimantan Barat',
    group: 'pink',
    colorHex: COLOR_GROUP_HEX.pink,
    price: 1_400_000,
    rents: [110_000, 500_000, 1_400_000, 3_800_000, 5_400_000, 6_800_000],
    houseCost: 1_000_000,
    landmark: 'khatulistiwa',
  },
  {
    id: 12,
    name: 'PLN Nusantara',
    shortName: 'PLN',
    type: 'utility',
    price: 1_500_000,
    description: 'Sewa: 4x dadu (×Rp10.000), atau 10x jika memiliki kedua utilitas.',
  },
  {
    id: 13,
    name: 'Banjarmasin',
    shortName: 'Banjarmasin',
    type: 'city',
    region: 'Kalimantan Selatan',
    group: 'pink',
    colorHex: COLOR_GROUP_HEX.pink,
    price: 1_400_000,
    rents: [110_000, 520_000, 1_500_000, 4_000_000, 5_600_000, 7_000_000],
    houseCost: 1_000_000,
    landmark: 'pinisi',
  },
  {
    id: 14,
    name: 'Balikpapan',
    shortName: 'Balikpapan',
    type: 'city',
    region: 'Kalimantan Timur',
    group: 'pink',
    colorHex: COLOR_GROUP_HEX.pink,
    price: 1_600_000,
    rents: [130_000, 600_000, 1_700_000, 4_500_000, 6_200_000, 7_800_000],
    houseCost: 1_000_000,
    landmark: 'balai',
  },
  {
    id: 15,
    name: 'Pelabuhan Tanjung Priok',
    shortName: 'Tj. Priok',
    type: 'transit',
    transitSubtype: 'port',
    price: 2_000_000,
    description: 'Jalur laut utama Nusantara. Sewa naik sesuai jumlah aset transportasi.',
  },
  {
    id: 16,
    name: 'Makassar',
    shortName: 'Makassar',
    type: 'city',
    region: 'Sulawesi Selatan',
    group: 'orange',
    colorHex: COLOR_GROUP_HEX.orange,
    price: 1_800_000,
    rents: [150_000, 700_000, 1_900_000, 5_000_000, 6_800_000, 8_600_000],
    houseCost: 1_000_000,
    landmark: 'phinisi',
  },
  {
    id: 17,
    name: 'Dana Umum',
    shortName: 'Dana Umum',
    type: 'community',
    description: 'Ambil satu kartu Dana Umum Nusantara.',
  },
  {
    id: 18,
    name: 'Manado',
    shortName: 'Manado',
    type: 'city',
    region: 'Sulawesi Utara',
    group: 'orange',
    colorHex: COLOR_GROUP_HEX.orange,
    price: 1_800_000,
    rents: [150_000, 720_000, 2_000_000, 5_200_000, 7_000_000, 8_800_000],
    houseCost: 1_000_000,
    landmark: 'bunaken',
  },
  {
    id: 19,
    name: 'Jayapura',
    shortName: 'Jayapura',
    type: 'city',
    region: 'Papua',
    group: 'orange',
    colorHex: COLOR_GROUP_HEX.orange,
    price: 2_000_000,
    rents: [170_000, 800_000, 2_200_000, 5_600_000, 7_600_000, 9_400_000],
    houseCost: 1_000_000,
    landmark: 'honai',
  },

  // Corner 20: Free Parking
  {
    id: 20,
    name: 'PARKIR GRATIS',
    shortName: 'PARKIR GRATIS',
    type: 'free_parking',
    description: 'Singgah sejenak menikmati panorama Nusantara. Bebas biaya!',
  },

  // Side 2: Top row (21 -> 29)
  {
    id: 21,
    name: 'Solo',
    shortName: 'Solo',
    type: 'city',
    region: 'Jawa Tengah',
    group: 'red',
    colorHex: COLOR_GROUP_HEX.red,
    price: 2_200_000,
    rents: [190_000, 900_000, 2_400_000, 6_200_000, 8_200_000, 10_000_000],
    houseCost: 1_500_000,
    landmark: 'pendopo',
  },
  {
    id: 22,
    name: 'Kesempatan',
    shortName: 'Kesempatan',
    type: 'chance',
    description: 'Ambil satu kartu Kesempatan Nusantara.',
  },
  {
    id: 23,
    name: 'Semarang',
    shortName: 'Semarang',
    type: 'city',
    region: 'Jawa Tengah',
    group: 'red',
    colorHex: COLOR_GROUP_HEX.red,
    price: 2_200_000,
    rents: [190_000, 920_000, 2_500_000, 6_400_000, 8_500_000, 10_200_000],
    houseCost: 1_500_000,
    landmark: 'lawangsewu',
  },
  {
    id: 24,
    name: 'Yogyakarta',
    shortName: 'Yogyakarta',
    type: 'city',
    region: 'DI Yogyakarta',
    group: 'red',
    colorHex: COLOR_GROUP_HEX.red,
    price: 2_400_000,
    rents: [210_000, 1_000_000, 2_800_000, 7_000_000, 9_000_000, 11_000_000],
    houseCost: 1_500_000,
    landmark: 'tugu',
  },
  {
    id: 25,
    name: 'Bandara Soekarno-Hatta',
    shortName: 'Soetta',
    type: 'transit',
    transitSubtype: 'airport',
    price: 2_000_000,
    description: 'Hub udara terbesar Indonesia. Sewa naik sesuai jumlah aset transportasi.',
  },
  {
    id: 26,
    name: 'Medan',
    shortName: 'Medan',
    type: 'city',
    region: 'Sumatera Utara',
    group: 'yellow',
    colorHex: COLOR_GROUP_HEX.yellow,
    price: 2_600_000,
    rents: [230_000, 1_100_000, 3_200_000, 7_600_000, 9_500_000, 11_400_000],
    houseCost: 1_500_000,
    landmark: 'siger',
  },
  {
    id: 27,
    name: 'Banda Aceh',
    shortName: 'Banda Aceh',
    type: 'city',
    region: 'Aceh',
    group: 'yellow',
    colorHex: COLOR_GROUP_HEX.yellow,
    price: 2_600_000,
    rents: [230_000, 1_100_000, 3_300_000, 7_800_000, 9_700_000, 11_600_000],
    houseCost: 1_500_000,
    landmark: 'baiturrahman',
  },
  {
    id: 28,
    name: 'PDAM Nusantara',
    shortName: 'PDAM',
    type: 'utility',
    price: 1_500_000,
    description: 'Sewa: 4x dadu (×Rp10.000), atau 10x jika memiliki kedua utilitas.',
  },
  {
    id: 29,
    name: 'Bandung',
    shortName: 'Bandung',
    type: 'city',
    region: 'Jawa Barat',
    group: 'yellow',
    colorHex: COLOR_GROUP_HEX.yellow,
    price: 2_800_000,
    rents: [250_000, 1_200_000, 3_600_000, 8_200_000, 10_200_000, 12_000_000],
    houseCost: 1_500_000,
    landmark: 'gedungsate',
  },

  // Corner 30: Go to Jail
  {
    id: 30,
    name: 'MASUK PENJARA',
    shortName: 'MASUK PENJARA',
    type: 'go_to_jail',
    description: 'Langsung menuju Penjara tanpa melewati bonus MULAI.',
  },

  // Side 3: Right row (31 -> 39)
  {
    id: 31,
    name: 'Lombok',
    shortName: 'Lombok',
    type: 'city',
    region: 'Nusa Tenggara Barat',
    group: 'green',
    colorHex: COLOR_GROUP_HEX.green,
    price: 3_000_000,
    rents: [270_000, 1_300_000, 3_900_000, 8_800_000, 10_800_000, 12_600_000],
    houseCost: 2_000_000,
    landmark: 'pura',
  },
  {
    id: 32,
    name: 'Labuan Bajo',
    shortName: 'Labuan Bajo',
    type: 'city',
    region: 'Nusa Tenggara Timur',
    group: 'green',
    colorHex: COLOR_GROUP_HEX.green,
    price: 3_000_000,
    rents: [270_000, 1_350_000, 4_000_000, 9_000_000, 11_000_000, 12_800_000],
    houseCost: 2_000_000,
    landmark: 'komodo',
  },
  {
    id: 33,
    name: 'Dana Umum',
    shortName: 'Dana Umum',
    type: 'community',
    description: 'Ambil satu kartu Dana Umum Nusantara.',
  },
  {
    id: 34,
    name: 'Bali',
    shortName: 'Bali',
    type: 'city',
    region: 'Pulau Dewata',
    group: 'green',
    colorHex: COLOR_GROUP_HEX.green,
    price: 3_200_000,
    rents: [300_000, 1_500_000, 4_400_000, 9_800_000, 11_800_000, 13_800_000],
    houseCost: 2_000_000,
    landmark: 'pura',
  },
  {
    id: 35,
    name: 'Bandara Ngurah Rai',
    shortName: 'Ngurah Rai',
    type: 'transit',
    transitSubtype: 'airport',
    price: 2_000_000,
    description: 'Gerbang wisata Bali. Sewa naik sesuai jumlah aset transportasi.',
  },
  {
    id: 36,
    name: 'Kesempatan',
    shortName: 'Kesempatan',
    type: 'chance',
    description: 'Ambil satu kartu Kesempatan Nusantara.',
  },
  {
    id: 37,
    name: 'Surabaya',
    shortName: 'Surabaya',
    type: 'city',
    region: 'Jawa Timur',
    group: 'darkblue',
    colorHex: COLOR_GROUP_HEX.darkblue,
    price: 3_500_000,
    rents: [350_000, 1_750_000, 5_000_000, 11_000_000, 13_000_000, 15_000_000],
    houseCost: 2_000_000,
    landmark: 'suramadu',
  },
  {
    id: 38,
    name: 'Pajak Barang Mewah',
    shortName: 'Pajak Mewah',
    type: 'tax',
    taxAmount: 1_000_000,
    description: 'Bayar pajak barang mewah sebesar Rp1.000.000.',
  },
  {
    id: 39,
    name: 'Jakarta',
    shortName: 'Jakarta',
    type: 'city',
    region: 'DKI Jakarta',
    group: 'darkblue',
    colorHex: COLOR_GROUP_HEX.darkblue,
    price: 4_000_000,
    rents: [500_000, 2_000_000, 6_000_000, 14_000_000, 17_000_000, 20_000_000],
    houseCost: 2_000_000,
    landmark: 'monas',
  },
];

export const GROUP_TILES: Record<ColorGroup, number[]> = {
  brown: [1, 3],
  lightblue: [6, 8, 9],
  pink: [11, 13, 14],
  orange: [16, 18, 19],
  red: [21, 23, 24],
  yellow: [26, 27, 29],
  green: [31, 32, 34],
  darkblue: [37, 39],
};

export const TRANSIT_TILES = [5, 15, 25, 35];
export const UTILITY_TILES = [12, 28];
export const TRANSIT_RENTS = [0, 250_000, 500_000, 1_000_000, 2_000_000];

export function isOwnableTile(tile: TileDef): boolean {
  return tile.type === 'city' || tile.type === 'transit' || tile.type === 'utility';
}

export function getTile(id: number): TileDef {
  return BOARD_TILES[((id % 40) + 40) % 40];
}

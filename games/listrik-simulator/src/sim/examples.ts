import { CircuitComponent, CircuitExample, Wire } from './types';

function c(
  id: string,
  type: CircuitComponent['type'],
  label: string,
  x: number,
  y: number,
  rotation = 0,
  params: CircuitComponent['params'] = {}
): CircuitComponent {
  return { id, type, label, x, y, rotation, params };
}

function w(
  id: string,
  fromCompId: string,
  fromTermId: string,
  toCompId: string,
  toTermId: string,
  color = '#dc2626',
  isPE = false
): Wire {
  return { id, fromCompId, fromTermId, toCompId, toTermId, color, style: 'orthogonal', isPE };
}

export const CIRCUIT_EXAMPLES: CircuitExample[] = [
  // 1
  {
    id: 'ex_battery_lamp',
    title: '1. Baterai & Satu Lampu',
    category: 'Dasar DC',
    difficulty: 'Pemula',
    summary: 'Rangkaian tertutup paling sederhana: baterai 9V menyalakan satu lampu pijar.',
    explanation:
      'Ketika saklar SW1 ditutup, arus listrik mengalir dari kutub positif (+) baterai melewati saklar dan filamen lampu pijar lalu kembali ke kutub negatif (-). Lampu menyala karena daya listrik diubah menjadi cahaya dan panas (P = V × I).',
    formulas: ['I = V / R', 'P = V × I'],
    circuit: {
      id: 'ex_battery_lamp',
      name: 'Baterai & Satu Lampu',
      components: [
        c('b1', 'battery_9v', 'B1', 200, 260, 0, { voltage: 9, internalResistance: 0.5, enabled: true }),
        c('sw1', 'spst', 'SW1', 360, 160, 0, { closed: true }),
        c('h1', 'lamp_incandescent', 'H1', 500, 260, 90, { resistance: 18, ratedVoltage: 9, powerRating: 8 }),
        c('v1', 'voltmeter', 'V1', 640, 260, 90, { meterMode: 'V' }),
        c('g1', 'ground', 'GND', 200, 360, 0),
      ],
      wires: [
        w('w1', 'b1', 'p', 'sw1', 'p', '#dc2626'),
        w('w2', 'sw1', 'n', 'h1', 'p', '#dc2626'),
        w('w3', 'h1', 'n', 'b1', 'n', '#0f172a'),
        w('w4', 'h1', 'p', 'v1', 'p', '#d97706'),
        w('w5', 'h1', 'n', 'v1', 'n', '#0f172a'),
        w('w6', 'b1', 'n', 'g1', 'g', '#0f172a'),
      ],
    },
  },
  // 2
  {
    id: 'ex_bat_series',
    title: '2. Dua Baterai Seri',
    category: 'Seri & Paralel',
    difficulty: 'Pemula',
    summary: 'Dua baterai 9V disusun seri menghasilkan tegangan total 18V.',
    explanation:
      'Hubungan seri menjumlahkan tegangan (Vtot = V1 + V2 = 18V) sementara arus tetap sama pada satu lintasan. Tegangan lebih tinggi membuat arus melewati beban lebih besar.',
    formulas: ['V_total = V1 + V2', 'I = V_total / R'],
    circuit: {
      id: 'ex_bat_series',
      name: 'Dua Baterai Seri',
      components: [
        c('b1', 'battery_9v', 'B1', 200, 220, 0, { voltage: 9, internalResistance: 0.5, enabled: true }),
        c('b2', 'battery_9v', 'B2', 200, 340, 0, { voltage: 9, internalResistance: 0.5, enabled: true }),
        c('r1', 'resistor', 'R1', 420, 200, 0, { resistance: 180, powerRating: 3 }),
        c('a1', 'ammeter', 'A1', 420, 340, 180, { meterMode: 'I' }),
      ],
      wires: [
        w('w1', 'b1', 'n', 'b2', 'p', '#d97706'),
        w('w2', 'b1', 'p', 'r1', 'p', '#dc2626'),
        w('w3', 'r1', 'n', 'a1', 'p', '#dc2626'),
        w('w4', 'a1', 'n', 'b2', 'n', '#0f172a'),
      ],
    },
  },
  // 3
  {
    id: 'ex_bat_parallel',
    title: '3. Dua Baterai Paralel',
    category: 'Seri & Paralel',
    difficulty: 'Pemula',
    summary: 'Dua baterai 12V paralel mempertahankan tegangan 12V dengan kapasitas arus ganda.',
    explanation:
      'Pada hubungan paralel, kutub positif digabung dengan positif dan negatif dengan negatif. Tegangan tetap 12V, namun setiap baterai hanya menanggung setengah dari arus beban.',
    formulas: ['V_total = V1 = V2', 'I_total = I1 + I2'],
    circuit: {
      id: 'ex_bat_parallel',
      name: 'Dua Baterai Paralel',
      components: [
        c('b1', 'battery_12v', 'B1', 200, 260, 0, { voltage: 12, internalResistance: 0.4, enabled: true }),
        c('b2', 'battery_12v', 'B2', 320, 260, 0, { voltage: 12, internalResistance: 0.4, enabled: true }),
        c('h1', 'lamp_incandescent', 'H1', 500, 260, 90, { resistance: 24, ratedVoltage: 12, powerRating: 10 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'b2', 'p', '#dc2626'),
        w('w2', 'b2', 'p', 'h1', 'p', '#dc2626'),
        w('w3', 'b1', 'n', 'b2', 'n', '#0f172a'),
        w('w4', 'b2', 'n', 'h1', 'n', '#0f172a'),
      ],
    },
  },
  // 4
  {
    id: 'ex_lamp_series',
    title: '4. Dua Lampu Seri',
    category: 'Seri & Paralel',
    difficulty: 'Pemula',
    summary: 'Tegangan terbagi merata ke dua lampu identik sehingga menyala lebih redup.',
    explanation:
      'Karena arus harus melewati H1 dan H2 berurutan, resistansi total menjadi 2R. Setiap lampu menerima setengah tegangan sumber (6V dari 12V), sehingga keduanya redup.',
    formulas: ['R_total = R1 + R2', 'V1 = V2 = V / 2'],
    circuit: {
      id: 'ex_lamp_series',
      name: 'Dua Lampu Seri',
      components: [
        c('b1', 'battery_12v', 'B1', 200, 260, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('h1', 'lamp_incandescent', 'H1', 360, 180, 0, { resistance: 24, ratedVoltage: 12, powerRating: 8 }),
        c('h2', 'lamp_incandescent', 'H2', 520, 180, 0, { resistance: 24, ratedVoltage: 12, powerRating: 8 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'h1', 'p', '#dc2626'),
        w('w2', 'h1', 'n', 'h2', 'p', '#d97706'),
        w('w3', 'h2', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 5
  {
    id: 'ex_lamp_parallel',
    title: '5. Dua Lampu Paralel',
    category: 'Seri & Paralel',
    difficulty: 'Pemula',
    summary: 'Kedua lampu menerima tegangan penuh 12V dan menyala terang maksimal.',
    explanation:
      'Pada rangkaian paralel, masing-masing cabang menerima tegangan penuh dari sumber. Jika satu lampu dimatikan/putus, lampu lainnya tetap menyala normal.',
    formulas: ['1/R_eq = 1/R1 + 1/R2', 'V1 = V2 = V_sumber'],
    circuit: {
      id: 'ex_lamp_parallel',
      name: 'Dua Lampu Paralel',
      components: [
        c('b1', 'battery_12v', 'B1', 200, 260, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('h1', 'lamp_incandescent', 'H1', 380, 260, 90, { resistance: 24, ratedVoltage: 12, powerRating: 8 }),
        c('h2', 'lamp_incandescent', 'H2', 520, 260, 90, { resistance: 24, ratedVoltage: 12, powerRating: 8 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'h1', 'p', '#dc2626'),
        w('w2', 'h1', 'p', 'h2', 'p', '#dc2626'),
        w('w3', 'b1', 'n', 'h1', 'n', '#0f172a'),
        w('w4', 'h1', 'n', 'h2', 'n', '#0f172a'),
      ],
    },
  },
  // 6
  {
    id: 'ex_r_series',
    title: '6. Rangkaian Resistor Seri',
    category: 'Seri & Paralel',
    difficulty: 'Pemula',
    summary: 'Buktikan hukum Ohm pada resistor 100Ω, 220Ω, dan 330Ω seri.',
    explanation:
      'Resistansi total adalah jumlah seluruh resistor: 100 + 220 + 330 = 650Ω. Arus pada setiap titik sama besar sekitar 18,5 mA.',
    formulas: ['R_tot = R1 + R2 + R3', 'I = V / R_tot'],
    circuit: {
      id: 'ex_r_series',
      name: 'Rangkaian Resistor Seri',
      components: [
        c('b1', 'battery_12v', 'B1', 180, 260, 0, { voltage: 12, internalResistance: 0.1, enabled: true }),
        c('r1', 'resistor', 'R1', 320, 160, 0, { resistance: 100, powerRating: 0.5 }),
        c('r2', 'resistor', 'R2', 460, 160, 0, { resistance: 220, powerRating: 0.5 }),
        c('r3', 'resistor', 'R3', 600, 160, 0, { resistance: 330, powerRating: 0.5 }),
        c('a1', 'ammeter', 'A1', 420, 340, 180, { meterMode: 'I' }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'r1', 'p', '#dc2626'),
        w('w2', 'r1', 'n', 'r2', 'p', '#d97706'),
        w('w3', 'r2', 'n', 'r3', 'p', '#d97706'),
        w('w4', 'r3', 'n', 'a1', 'p', '#0f172a'),
        w('w5', 'a1', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 7
  {
    id: 'ex_r_parallel',
    title: '7. Rangkaian Resistor Paralel',
    category: 'Seri & Paralel',
    difficulty: 'Pemula',
    summary: 'Dua resistor 200Ω paralel menghasilkan hambatan ekuivalen 100Ω.',
    explanation:
      'Hambatan ekuivalen paralel selalu lebih kecil daripada resistor terkecil. Masing-masing cabang menarik 60 mA dari sumber 12V (total 120 mA).',
    formulas: ['R_eq = (R1 × R2) / (R1 + R2)', 'I_tot = I1 + I2'],
    circuit: {
      id: 'ex_r_parallel',
      name: 'Rangkaian Resistor Paralel',
      components: [
        c('b1', 'battery_12v', 'B1', 200, 260, 0, { voltage: 12, internalResistance: 0.1, enabled: true }),
        c('r1', 'resistor', 'R1', 380, 260, 90, { resistance: 200, powerRating: 1 }),
        c('r2', 'resistor', 'R2', 520, 260, 90, { resistance: 200, powerRating: 1 }),
        c('a1', 'ammeter', 'A1', 300, 160, 0, { meterMode: 'I' }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'a1', 'p', '#dc2626'),
        w('w2', 'a1', 'n', 'r1', 'p', '#dc2626'),
        w('w3', 'r1', 'p', 'r2', 'p', '#dc2626'),
        w('w4', 'r1', 'n', 'b1', 'n', '#0f172a'),
        w('w5', 'r2', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 8
  {
    id: 'ex_voltage_divider',
    title: '8. Pembagi Tegangan (Voltage Divider)',
    category: 'Dasar DC',
    difficulty: 'Pemula',
    summary: 'Menggunakan dua resistor 1kΩ untuk membagi tegangan 12V menjadi 6V.',
    explanation:
      'Titik tengah di antara R1 dan R2 mengeluarkan tegangan proporsional terhadap rasio resistansi: Vout = Vin × R2 / (R1 + R2). Klik voltmeter untuk melihat hasil tepat 6,00 V.',
    formulas: ['V_out = V_in × (R2 / (R1 + R2))'],
    circuit: {
      id: 'ex_voltage_divider',
      name: 'Pembagi Tegangan',
      components: [
        c('b1', 'battery_12v', 'B1', 200, 260, 0, { voltage: 12, internalResistance: 0.1, enabled: true }),
        c('r1', 'resistor', 'R1', 380, 180, 90, { resistance: 1000, powerRating: 0.5 }),
        c('r2', 'resistor', 'R2', 380, 320, 90, { resistance: 1000, powerRating: 0.5 }),
        c('v1', 'voltmeter', 'V1', 540, 320, 90, { meterMode: 'V' }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'r1', 'p', '#dc2626'),
        w('w2', 'r1', 'n', 'r2', 'p', '#d97706'),
        w('w3', 'r2', 'n', 'b1', 'n', '#0f172a'),
        w('w4', 'r2', 'p', 'v1', 'p', '#d97706'),
        w('w5', 'r2', 'n', 'v1', 'n', '#0f172a'),
      ],
    },
  },
  // 9
  {
    id: 'ex_led_resistor',
    title: '9. LED dengan Resistor Pembatas',
    category: 'Semikonduktor',
    difficulty: 'Pemula',
    summary: 'Melindungi LED dari arus berlebih menggunakan resistor seri 330Ω.',
    explanation:
      'LED memiliki tegangan maju (Vf) sekitar 2,0V. Tanpa resistor pembatas, arus bisa merusak LED. Dengan R = 330Ω dan sumber 9V: I = (9 - 2) / 330 ≈ 21 mA (aman dan terang).',
    formulas: ['R = (V_s - V_f) / I_LED'],
    circuit: {
      id: 'ex_led_resistor',
      name: 'LED dengan Resistor Pembatas',
      components: [
        c('b1', 'battery_9v', 'B1', 200, 260, 0, { voltage: 9, internalResistance: 0.5, enabled: true }),
        c('r1', 'resistor', 'R1', 360, 180, 0, { resistance: 330, powerRating: 0.5 }),
        c('d1', 'led', 'D1', 520, 260, 90, { forwardVoltage: 2.0, ratedCurrent: 0.025, ledColor: '#ef4444' }),
        c('a1', 'ammeter', 'A1', 360, 340, 180, { meterMode: 'I' }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'r1', 'p', '#dc2626'),
        w('w2', 'r1', 'n', 'd1', 'p', '#dc2626'),
        w('w3', 'd1', 'n', 'a1', 'p', '#0f172a'),
        w('w4', 'a1', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 10
  {
    id: 'ex_switch_lamp',
    title: '10. Saklar & Lampu',
    category: 'Dasar DC',
    difficulty: 'Pemula',
    summary: 'Kendali ON/OFF lampu dengan saklar SPST interaktif.',
    explanation:
      'Klik saklar SW1 langsung di bidang kerja untuk membuka atau menutup jalur arus. Saat saklar terbuka, tidak ada lintasan tertutup sehingga arus bernilai 0 mA.',
    formulas: ['R_open ≈ ∞ Ω', 'R_closed ≈ 0 Ω'],
    circuit: {
      id: 'ex_switch_lamp',
      name: 'Saklar & Lampu',
      components: [
        c('b1', 'battery_12v', 'B1', 200, 260, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('sw1', 'spst', 'SW1', 360, 160, 0, { closed: false }),
        c('h1', 'lamp_incandescent', 'H1', 520, 260, 90, { resistance: 24, ratedVoltage: 12, powerRating: 8 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'sw1', 'p', '#dc2626'),
        w('w2', 'sw1', 'n', 'h1', 'p', '#dc2626'),
        w('w3', 'h1', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 11
  {
    id: 'ex_two_way_switch',
    title: '11. Saklar Dua Arah (SPDT)',
    category: 'Dasar DC',
    difficulty: 'Menengah',
    summary: 'Mengalihkan arus antara lampu hijau dan merah memakai saklar tukar SPDT.',
    explanation:
      'Saklar SPDT (Single Pole Double Throw) menghubungkan terminal COM ke salah satu output (1 atau 2). Klik SW1 untuk berpindah antar lampu indikator.',
    formulas: ['COM → NO (Posisi 0)', 'COM → NC (Posisi 1)'],
    circuit: {
      id: 'ex_two_way_switch',
      name: 'Saklar Dua Arah',
      components: [
        c('b1', 'battery_12v', 'B1', 180, 260, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('sw1', 'spdt', 'SW1', 320, 260, 0, { position: 0 }),
        c('h1', 'lamp_indicator', 'H1', 500, 180, 0, { resistance: 100, ratedVoltage: 12, ledColor: '#22c55e' }),
        c('h2', 'lamp_indicator', 'H2', 500, 340, 0, { resistance: 100, ratedVoltage: 12, ledColor: '#ef4444' }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'sw1', 'com', '#dc2626'),
        w('w2', 'sw1', 'no', 'h1', 'p', '#16a34a'),
        w('w3', 'sw1', 'nc', 'h2', 'p', '#d97706'),
        w('w4', 'h1', 'n', 'b1', 'n', '#0f172a'),
        w('w5', 'h2', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 12
  {
    id: 'ex_rc_charge',
    title: '12. RC Charging Circuit',
    category: 'Kapasitor & Induktor',
    difficulty: 'Menengah',
    summary: 'Pengisian kapasitor elektrolit 1000µF melalui resistor 1kΩ (τ = 1 detik).',
    explanation:
      'Konstanta waktu RC adalah τ = R × C = 1000 × 0,001 = 1 detik. Dalam 1 detik, tegangan kapasitor mencapai 63,2% dari sumber (≈6,3V). Buka panel Analisis/Osiloskop untuk melihat kurva pengisian eksponensial.',
    formulas: ['τ = R × C', 'V_c(t) = V_s (1 - e^{-t/τ})', 'E = ½ C V²'],
    circuit: {
      id: 'ex_rc_charge',
      name: 'RC Charging Circuit',
      components: [
        c('b1', 'battery_12v', 'B1', 180, 260, 0, { voltage: 10, internalResistance: 0.1, enabled: true }),
        c('sw1', 'spst', 'SW1', 300, 160, 0, { closed: true }),
        c('r1', 'resistor', 'R1', 420, 160, 0, { resistance: 1000, powerRating: 0.5 }),
        c('c1', 'cap_electrolytic', 'C1', 540, 260, 90, { capacitance: 1000e-6, voltageRating: 25, esr: 0.5 }),
        c('v1', 'voltmeter', 'V1', 660, 260, 90, { meterMode: 'V' }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'sw1', 'p', '#dc2626'),
        w('w2', 'sw1', 'n', 'r1', 'p', '#dc2626'),
        w('w3', 'r1', 'n', 'c1', 'p', '#dc2626'),
        w('w4', 'c1', 'n', 'b1', 'n', '#0f172a'),
        w('w5', 'c1', 'p', 'v1', 'p', '#d97706'),
        w('w6', 'c1', 'n', 'v1', 'n', '#0f172a'),
      ],
    },
  },
  // 13
  {
    id: 'ex_rc_discharge',
    title: '13. RC Discharging (Switch SPDT)',
    category: 'Kapasitor & Induktor',
    difficulty: 'Menengah',
    summary: 'Isi kapasitor pada posisi 0, lalu alihkan saklar ke posisi 1 untuk mengosongkan muatan.',
    explanation:
      'Gunakan saklar SPDT untuk memilih mode pengisian (melalui R1 ke sumber) atau pengosongan (melalui R2 ke lampu/ground). Energi tersimpan E = ½CV² dilepaskan ke beban.',
    formulas: ['V_c(t) = V_0 · e^{-t/τ}', 'Q = C × V'],
    circuit: {
      id: 'ex_rc_discharge',
      name: 'RC Discharging Circuit',
      components: [
        c('b1', 'battery_12v', 'B1', 180, 240, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('sw1', 'spdt', 'SW1', 320, 240, 0, { position: 0 }),
        c('r1', 'resistor', 'R1', 460, 160, 0, { resistance: 470, powerRating: 0.5 }),
        c('c1', 'cap_electrolytic', 'C1', 560, 260, 90, { capacitance: 1000e-6, voltageRating: 25, esr: 0.5 }),
        c('r2', 'resistor', 'R2', 440, 340, 0, { resistance: 1000, powerRating: 0.5 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'sw1', 'no', '#dc2626'),
        w('w2', 'sw1', 'com', 'r1', 'p', '#d97706'),
        w('w3', 'r1', 'n', 'c1', 'p', '#d97706'),
        w('w4', 'sw1', 'nc', 'r2', 'p', '#2563eb'),
        w('w5', 'r2', 'n', 'c1', 'n', '#0f172a'),
        w('w6', 'c1', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 14
  {
    id: 'ex_half_rectifier',
    title: '14. Penyearah Setengah Gelombang',
    category: 'AC & Instalasi',
    difficulty: 'Menengah',
    summary: 'Satu dioda mengubah AC sinus 12V menjadi DC berdenyut satu arah.',
    explanation:
      'Dioda hanya menghantar saat setengah siklus positif (anode > katode) dan memblokir setengah siklus negatif. Buka Osiloskop untuk membandingkan Ch A (AC) dan Ch B (DC).',
    formulas: ['V_peak = V_rms × √2', 'V_dc ≈ (V_peak - V_f) / π'],
    circuit: {
      id: 'ex_half_rectifier',
      name: 'Penyearah Setengah Gelombang',
      components: [
        c('ac1', 'ac_supply_12v', 'VAC1', 180, 260, 0, { voltage: 12, frequency: 50, waveform: 'sine', internalResistance: 0.5, enabled: true }),
        c('d1', 'diode', 'D1', 360, 180, 0, { forwardVoltage: 0.7 }),
        c('r1', 'resistor', 'R1', 520, 260, 90, { resistance: 220, powerRating: 2 }),
        c('g1', 'ground', 'GND', 180, 360, 0),
      ],
      wires: [
        w('w1', 'ac1', 'p', 'd1', 'p', '#92400e'),
        w('w2', 'd1', 'n', 'r1', 'p', '#dc2626'),
        w('w3', 'r1', 'n', 'ac1', 'n', '#2563eb'),
        w('w4', 'ac1', 'n', 'g1', 'g', '#2563eb'),
      ],
    },
  },
  // 15
  {
    id: 'ex_bridge_rectifier',
    title: '15. Bridge Rectifier (Gelombang Penuh)',
    category: 'AC & Instalasi',
    difficulty: 'Menengah',
    summary: 'Penyearah jembatan 4-dioda mengubah kedua setengah siklus AC menjadi DC.',
    explanation:
      'Bridge rectifier menggunakan 4 dioda sehingga kedua puncak positif dan negatif AC diarahkan ke kutub positif (+) beban R1. Tegangan keluaran turun sekitar 2×Vf ≈ 1,4V.',
    formulas: ['V_dc_peak = V_peak - 2·V_f'],
    circuit: {
      id: 'ex_bridge_rectifier',
      name: 'Bridge Rectifier',
      components: [
        c('ac1', 'ac_supply_12v', 'VAC1', 180, 260, 0, { voltage: 12, frequency: 50, waveform: 'sine', internalResistance: 0.5, enabled: true }),
        c('br1', 'bridge_rectifier', 'BR1', 360, 260, 0, { forwardVoltage: 0.7 }),
        c('r1', 'resistor', 'R1', 540, 260, 90, { resistance: 220, powerRating: 2 }),
      ],
      wires: [
        w('w1', 'ac1', 'p', 'br1', 'ac1', '#92400e'),
        w('w2', 'ac1', 'n', 'br1', 'ac2', '#2563eb'),
        w('w3', 'br1', 'pos', 'r1', 'p', '#dc2626'),
        w('w4', 'r1', 'n', 'br1', 'neg', '#0f172a'),
      ],
    },
  },
  // 16
  {
    id: 'ex_filter_cap',
    title: '16. Filter Kapasitor Perata DC',
    category: 'Kapasitor & Induktor',
    difficulty: 'Lanjut',
    summary: 'Bridge rectifier + kapasitor elektrolit 1000µF untuk meratakan ripple DC.',
    explanation:
      'Kapasitor mengisi saat puncak gelombang dari penyearah dan mempertahankan tegangan saat gelombang turun, menghasilkan output DC yang jauh lebih rata.',
    formulas: ['V_ripple ≈ I_load / (2 · f · C)'],
    circuit: {
      id: 'ex_filter_cap',
      name: 'Filter Kapasitor',
      components: [
        c('ac1', 'ac_supply_12v', 'VAC1', 160, 260, 0, { voltage: 12, frequency: 50, waveform: 'sine', internalResistance: 0.5, enabled: true }),
        c('br1', 'bridge_rectifier', 'BR1', 320, 260, 0, { forwardVoltage: 0.7 }),
        c('c1', 'cap_electrolytic', 'C1', 460, 260, 90, { capacitance: 1000e-6, voltageRating: 25, esr: 0.4 }),
        c('r1', 'resistor', 'R1', 600, 260, 90, { resistance: 470, powerRating: 2 }),
      ],
      wires: [
        w('w1', 'ac1', 'p', 'br1', 'ac1', '#92400e'),
        w('w2', 'ac1', 'n', 'br1', 'ac2', '#2563eb'),
        w('w3', 'br1', 'pos', 'c1', 'p', '#dc2626'),
        w('w4', 'c1', 'p', 'r1', 'p', '#dc2626'),
        w('w5', 'c1', 'n', 'br1', 'neg', '#0f172a'),
        w('w6', 'r1', 'n', 'c1', 'n', '#0f172a'),
      ],
    },
  },
  // 17
  {
    id: 'ex_transistor_switch',
    title: '17. Transistor NPN sebagai Saklar',
    category: 'Semikonduktor',
    difficulty: 'Lanjut',
    summary: 'Arus basis kecil mengendalikan arus kolektor lebih besar untuk menyalakan lampu.',
    explanation:
      'Ketika saklar SW1 ditutup, arus kecil mengalir melalui R1 (1kΩ) ke Basis Q1. Transistor menjadi jenuh (saturasi) dan mengalirkan arus dari sumber 12V melewati lampu H1.',
    formulas: ['I_c = β × I_b', 'V_BE ≈ 0,7 V'],
    circuit: {
      id: 'ex_transistor_switch',
      name: 'Transistor sebagai Saklar',
      components: [
        c('b1', 'battery_12v', 'B1', 160, 260, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('sw1', 'spst', 'SW1', 260, 320, 0, { closed: true }),
        c('r1', 'resistor', 'R1', 360, 320, 0, { resistance: 1000, powerRating: 0.5 }),
        c('q1', 'bjt_npn', 'Q1', 500, 320, 0, { beta: 100, forwardVoltage: 0.7 }),
        c('h1', 'lamp_incandescent', 'H1', 520, 180, 90, { resistance: 24, ratedVoltage: 12, powerRating: 10 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'sw1', 'p', '#dc2626'),
        w('w2', 'sw1', 'n', 'r1', 'p', '#d97706'),
        w('w3', 'r1', 'n', 'q1', 'b', '#d97706'),
        w('w4', 'b1', 'p', 'h1', 'p', '#dc2626'),
        w('w5', 'h1', 'n', 'q1', 'c', '#dc2626'),
        w('w6', 'q1', 'e', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 18
  {
    id: 'ex_dc_motor',
    title: '18. Motor DC dengan Saklar & Fuse',
    category: 'Motor & Kontrol',
    difficulty: 'Pemula',
    summary: 'Menggerakkan motor DC 12V lengkap dengan sekring pengaman dan saklar.',
    explanation:
      'Motor berputar dengan RPM sebanding dengan tegangan terminal dan berkurang saat beban mekanis ditingkatkan. Ubah parameter Beban Mekanis pada panel properti untuk mengamati perubahan kecepatan dan arus.',
    formulas: ['ω ∝ V - I·R_a', 'P = τ · ω'],
    circuit: {
      id: 'ex_dc_motor',
      name: 'Motor DC dengan Saklar',
      components: [
        c('b1', 'battery_12v', 'B1', 180, 260, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('f1', 'fuse', 'F1', 300, 160, 0, { fuseRating: 5, resistance: 0.05 }),
        c('sw1', 'spst', 'SW1', 440, 160, 0, { closed: true }),
        c('m1', 'dc_motor', 'M1', 560, 260, 90, { resistance: 6, kv: 200, mechanicalLoad: 25, ratedVoltage: 12 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'f1', 'p', '#dc2626'),
        w('w2', 'f1', 'n', 'sw1', 'p', '#dc2626'),
        w('w3', 'sw1', 'n', 'm1', 'p', '#dc2626'),
        w('w4', 'm1', 'n', 'b1', 'n', '#0f172a'),
      ],
    },
  },
  // 19
  {
    id: 'ex_relay_circuit',
    title: '19. Rangkaian Relay Isolasi',
    category: 'Motor & Kontrol',
    difficulty: 'Menengah',
    summary: 'Sirkuit kontrol 5V memicu relay untuk menyalakan beban lampu 12V terpisah.',
    explanation:
      'Relay memisahkan sirkuit kendali tegangan rendah (kiri) dengan sirkuit beban arus besar (kanan). Klik SW1 untuk mengaktifkan kumparan elektromagnetik K1.',
    formulas: ['I_coil = V_coil / R_coil'],
    circuit: {
      id: 'ex_relay_circuit',
      name: 'Relay Circuit',
      components: [
        c('b1', 'dc_supply', 'V1', 140, 260, 0, { voltage: 5, internalResistance: 0.2, enabled: true }),
        c('sw1', 'spst', 'SW1', 260, 180, 0, { closed: true }),
        c('k1', 'relay', 'K1', 380, 260, 0, { coilVoltage: 5, coilResistance: 100 }),
        c('b2', 'battery_12v', 'B2', 640, 260, 0, { voltage: 12, internalResistance: 0.2, enabled: true }),
        c('h1', 'lamp_incandescent', 'H1', 520, 340, 0, { resistance: 24, ratedVoltage: 12, powerRating: 10 }),
      ],
      wires: [
        w('w1', 'b1', 'p', 'sw1', 'p', '#dc2626'),
        w('w2', 'sw1', 'n', 'k1', 'c1', '#dc2626'),
        w('w3', 'k1', 'c2', 'b1', 'n', '#0f172a'),
        w('w4', 'b2', 'p', 'k1', 'com', '#d97706'),
        w('w5', 'k1', 'no', 'h1', 'p', '#d97706'),
        w('w6', 'h1', 'n', 'b2', 'n', '#0f172a'),
      ],
    },
  },
  // 20
  {
    id: 'ex_ac_transformer',
    title: '20. Transformator Step-Down AC',
    category: 'AC & Instalasi',
    difficulty: 'Lanjut',
    summary: 'Menurunkan AC 220V (simulasi) ke 12V AC dengan rasio lilitan 220:12.',
    explanation:
      'Trafo bekerja berdasarkan induksi elektromagnetik pada arus AC. Rasio tegangan sebanding dengan jumlah lilitan: Vs = Vp × (Ns / Np). PERINGATAN: Hanya untuk simulasi edukasi!',
    formulas: ['V_p / V_s = N_p / N_s', 'P_out = η × P_in'],
    circuit: {
      id: 'ex_ac_transformer',
      name: 'Transformator AC',
      components: [
        c('ac1', 'ac_supply_220v', 'VAC1', 180, 260, 0, { voltage: 220, frequency: 50, waveform: 'sine', internalResistance: 0.5, enabled: true }),
        c('t1', 'transformer', 'T1', 360, 260, 0, { primaryTurns: 220, secondaryTurns: 12, efficiency: 0.95, internalResistance: 1.5 }),
        c('r1', 'resistor', 'R1', 540, 260, 90, { resistance: 100, powerRating: 5 }),
        c('v1', 'voltmeter', 'V1', 660, 260, 90, { meterMode: 'V' }),
      ],
      wires: [
        w('w1', 'ac1', 'p', 't1', 'p1', '#92400e'),
        w('w2', 'ac1', 'n', 't1', 'p2', '#2563eb'),
        w('w3', 't1', 's1', 'r1', 'p', '#d97706'),
        w('w4', 't1', 's2', 'r1', 'n', '#2563eb'),
        w('w5', 'r1', 'p', 'v1', 'p', '#d97706'),
        w('w6', 'r1', 'n', 'v1', 'n', '#2563eb'),
      ],
    },
  },
];

export const DEFAULT_STARTUP_CIRCUIT = CIRCUIT_EXAMPLES[0].circuit;

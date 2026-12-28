import { LabMode } from './types';

export interface LearningLesson {
  id: string;
  mode: LabMode;
  title: string;
  goal: string;
  steps: string[];
  exampleId?: string;
  hint: string;
}

export const LEARNING_MODES: Array<{ id: LabMode; title: string; description: string }> = [
  { id: 'free', title: 'Free Build', description: 'Rakit rangkaian bebas dari nol tanpa batasan.' },
  { id: 'guided', title: 'Guided Learning', description: 'Panduan langkah demi langkah memahami konsep listrik.' },
  { id: 'challenge', title: 'Electrical Challenge', description: 'Tantangan desain rangkaian dengan target nilai terukur.' },
  { id: 'troubleshooting', title: 'Troubleshooting', description: 'Temukan dan perbaiki gangguan pada rangkaian bermasalah.' },
  { id: 'ac_dc', title: 'AC/DC Lab', description: 'Bandingkan karakteristik arus searah dan bolak-balik.' },
  { id: 'electronics', title: 'Electronics Lab', description: 'Eksperimen dioda, LED, kapasitor, dan transistor.' },
];

export const LEARNING_LESSONS: LearningLesson[] = [
  {
    id: 'g1',
    mode: 'guided',
    title: 'Membuat Rangkaian Lampu Pertama',
    goal: 'Nyalakan lampu pijar H1 dengan baterai 9V dan kendalikan lewat saklar SW1.',
    steps: [
      'Buka contoh "1. Baterai & Satu Lampu" atau ambil Baterai 9V, SPST Switch, dan Lampu Pijar.',
      'Sambungkan terminal (+) baterai ke saklar, dari saklar ke lampu, dan kembali ke terminal (-) baterai.',
      'Tekan RUN, lalu klik saklar SW1 untuk mengamati arus berubah dari 0 mA ke ≈500 mA.',
    ],
    exampleId: 'ex_battery_lamp',
    hint: 'Pastikan kabel benar-benar mengunci pada titik terminal dan membentuk lintasan tertutup.',
  },
  {
    id: 'g2',
    mode: 'guided',
    title: 'Membuktikan Hukum Ohm',
    goal: 'Ukur perubahan arus saat nilai resistor diubah.',
    steps: [
      'Buka contoh "6. Rangkaian Resistor Seri".',
      'Catat arus pada Ammeter A1 saat total hambatan 650Ω (≈18,5 mA).',
      'Klik R1 lalu ubah menjadi 1kΩ — lihat arus langsung turun sesuai rumus I = V / R.',
    ],
    exampleId: 'ex_r_series',
    hint: 'Gunakan panel properti komponen untuk menggeser atau memilih nilai resistor standar.',
  },
  {
    id: 'c1',
    mode: 'challenge',
    title: 'Tantangan: Pembagi Tegangan 6V',
    goal: 'Hasilkan tepat 6,00 V dari sumber 12V menggunakan dua resistor.',
    steps: [
      'Buka contoh "8. Pembagi Tegangan".',
      'Ubah R1 dan R2 menjadi pasangan nilai yang berbeda tetapi rasionya tetap 1:1 (mis. 4,7kΩ & 4,7kΩ).',
      'Buktikan pada Voltmeter V1 bahwa tegangan tetap 6,00 V.',
    ],
    exampleId: 'ex_voltage_divider',
    hint: 'Tegangan bergantung pada rasio R2 / (R1 + R2).',
  },
  {
    id: 'c2',
    mode: 'challenge',
    title: 'Tantangan: Aman untuk LED',
    goal: 'Atur arus LED agar berada di kisaran 15 mA – 25 mA dari sumber 9V.',
    steps: [
      'Buka contoh "9. LED dengan Resistor Pembatas".',
      'Coba kurangi R1 ke 100Ω dan lihat peringatan OVERCURRENT.',
      'Kembalikan ke 330Ω atau 470Ω agar LED menyala terang dan aman.',
    ],
    exampleId: 'ex_led_resistor',
    hint: 'Gunakan rumus R = (9 - 2) / 0,020 = 350Ω.',
  },
  {
    id: 't1',
    mode: 'troubleshooting',
    title: 'Kasus: Lampu Tidak Menyala',
    goal: 'Periksa mengapa lampu pada contoh Saklar & Lampu mati.',
    steps: [
      'Buka contoh "10. Saklar & Lampu".',
      'Periksa status saklar SW1 pada bidang kerja.',
      'Klik saklar untuk menutup rangkaian dan perhatikan arah arus konvensional.',
    ],
    exampleId: 'ex_switch_lamp',
    hint: 'Rangkaian terbuka (open circuit) tidak bisa dialiri arus.',
  },
  {
    id: 'ac1',
    mode: 'ac_dc',
    title: 'Eksperimen AC → DC Penyearah Jembatan',
    goal: 'Amati bagaimana 4 dioda menyearahkan gelombang sinus menjadi DC berdenyut.',
    steps: [
      'Buka contoh "15. Bridge Rectifier".',
      'Buka Osiloskop dan amati gelombang sinus pada Ch A dan gelombang positif penuh pada Ch B.',
      'Bandingkan hasilnya dengan contoh "16. Filter Kapasitor" untuk melihat efek perataan.',
    ],
    exampleId: 'ex_bridge_rectifier',
    hint: 'Gunakan mode tampilan Electron vs Conventional di Pengaturan.',
  },
  {
    id: 'el1',
    mode: 'electronics',
    title: 'Transistor sebagai Saklar Elektronik',
    goal: 'Kendalikan beban 12V menggunakan arus basis kecil.',
    steps: [
      'Buka contoh "17. Transistor NPN sebagai Saklar".',
      'Tutup/buka SW1 untuk memicu Basis transistor Q1.',
      'Ubah nilai R1 dari 1kΩ ke 10kΩ dan amati perbedaan kecerahan lampu.',
    ],
    exampleId: 'ex_transistor_switch',
    hint: 'Arus kolektor dikendalikan oleh arus basis (Ic = β × Ib).',
  },
];

import { createDefaultItem } from './catalog';
import type { ExperimentPreset } from './types';
import { degToRad } from './vec2';

/**
 * 10 curated ready-to-run educational physics experiments centered around (0, 0).
 */
export function buildExperimentPresets(): ExperimentPreset[] {
  return [
    {
      id: 'prism-rainbow',
      number: 8,
      title: 'Eksperimen Prisma Pelangi',
      shortDesc: 'Cahaya putih terurai menjadi spektrum warna merah hingga ungu.',
      principle:
        'Setiap panjang gelombang cahaya memiliki indeks bias berbeda di dalam kaca (dispersi Cauchy). Cahaya ungu dibelokkan paling tajam, sedangkan cahaya merah paling sedikit.',
      formula: 'n(λ) = A + B/λ² · n₁ sin θ₁ = n₂ sin θ₂',
      recommendedAnalysis: {
        showNormals: true,
        showAngles: true,
        showFocalPoints: false,
        showPrincipalAxis: false,
      },
      items: [
        createDefaultItem('adjustable-beam', -265, 42, {
          id: 'p8_beam',
          angle: degToRad(-19),
          color: '#ffffff',
          intensity: 1.32,
          rayCount: 3,
          beamWidth: 10,
          spread: 0,
          range: 1400,
        }),
        createDefaultItem('prism-triangle', -20, 20, {
          id: 'p8_prism',
          width: 196,
          height: 174,
          refractiveIndex: 1.5,
          dispersion: 0.068,
          angle: 0,
        }),
        createDefaultItem('white-screen', 285, 85, {
          id: 'p8_screen',
          height: 290,
          angle: degToRad(-16),
        }),
      ],
    },
    {
      id: 'flat-mirror',
      number: 1,
      title: 'Pemantulan pada Cermin Datar',
      shortDesc: 'Hukum pemantulan: sudut datang selalu sama dengan sudut pantul.',
      principle:
        'Saat seberkas sinar laser mengenai permukaan cermin datar, sinar dipantulkan kembali dengan sudut yang sama persis terhadap garis normal.',
      formula: 'θᵢ = θᵣ',
      recommendedAnalysis: {
        showNormals: true,
        showAngles: true,
      },
      items: [
        createDefaultItem('laser-red', -235, -135, {
          id: 'p1_laser',
          angle: degToRad(30),
          range: 1200,
        }),
        createDefaultItem('flat-mirror', 0, 20, {
          id: 'p1_mirror',
          length: 250,
          angle: degToRad(-90),
        }),
        createDefaultItem('white-screen', 275, -100, {
          id: 'p1_screen',
          height: 200,
          angle: 0,
        }),
      ],
    },
    {
      id: 'concave-mirror',
      number: 2,
      title: 'Pemantulan Cermin Cekung',
      shortDesc: 'Sinar sejajar dipusatkan menuju satu titik fokus nyata F.',
      principle:
        'Cermin cekung bersifat konvergen (mengumpulkan sinar). Sinar yang datang sejajar sumbu utama akan dipantulkan tepat melalui titik fokus F di depan cermin.',
      formula: 'f = R / 2 · 1/f = 1/s + 1/s′',
      recommendedAnalysis: {
        showFocalPoints: true,
        showPrincipalAxis: true,
        showNormals: false,
      },
      items: [
        createDefaultItem('multi-ray', -250, 0, {
          id: 'p2_rays',
          angle: 0,
          rayCount: 7,
          beamWidth: 136,
          color: '#38d9ff',
          range: 1200,
        }),
        createDefaultItem('concave-mirror', 190, 0, {
          id: 'p2_mirror',
          length: 220,
          curvature: 0.52,
          angle: Math.PI, // faces left toward rays
        }),
      ],
    },
    {
      id: 'convex-mirror',
      number: 3,
      title: 'Pemantulan Cermin Cembung',
      shortDesc: 'Sinar sejajar disebarkan seolah berasal dari fokus maya di belakang cermin.',
      principle:
        'Cermin cembung bersifat divergen (menyebarkan sinar). Garis putus-putus merupakan perpanjangan sinar pantul yang bertemu di titik fokus maya F.',
      formula: 'f < 0 · 1/f = 1/s + 1/s′',
      recommendedAnalysis: {
        showFocalPoints: true,
        showPrincipalAxis: true,
      },
      items: [
        createDefaultItem('multi-ray', -260, 0, {
          id: 'p3_rays',
          angle: 0,
          rayCount: 7,
          beamWidth: 130,
          color: '#fbbf24',
          range: 1200,
        }),
        createDefaultItem('convex-mirror', 100, 0, {
          id: 'p3_mirror',
          length: 210,
          curvature: -0.5,
          angle: Math.PI, // curved front faces left toward incoming rays
        }),
      ],
    },
    {
      id: 'water-refraction',
      number: 4,
      title: 'Pembiasan Cahaya pada Air',
      shortDesc: 'Cahaya membelok mendekati garis normal saat masuk dari udara ke air.',
      principle:
        'Cepat rambat cahaya melambat saat memasuki medium lebih rapat seperti air (n = 1.333). Sesuai hukum Snellius, sinar dibiaskan mendekati garis normal.',
      formula: 'n₁ sin θ₁ = n₂ sin θ₂ (nₐᵢᵣ ≈ 1.333)',
      recommendedAnalysis: {
        showNormals: true,
        showAngles: true,
      },
      items: [
        createDefaultItem('laser-green', -250, -145, {
          id: 'p4_laser',
          angle: degToRad(34),
          range: 1300,
        }),
        createDefaultItem('water-tank', 25, 50, {
          id: 'p4_water',
          width: 300,
          height: 165,
          refractiveIndex: 1.333,
        }),
      ],
    },
    {
      id: 'convex-lens',
      number: 5,
      title: 'Pembiasan pada Lensa Cembung',
      shortDesc: 'Lensa konvergen memusatkan sinar sejajar menuju titik fokus F′.',
      principle:
        'Lensa cembung lebih tebal di tengah. Sinar sejajar mengalami dua kali pembiasan Snellius sehingga mengumpul di titik fokus nyata di seberang lensa.',
      formula: '1/f = (n − 1)(1/R₁ − 1/R₂)',
      recommendedAnalysis: {
        showFocalPoints: true,
        showPrincipalAxis: true,
      },
      items: [
        createDefaultItem('multi-ray', -270, 0, {
          id: 'p5_rays',
          angle: 0,
          rayCount: 7,
          beamWidth: 112,
          color: '#38bdf8',
          range: 1300,
        }),
        createDefaultItem('biconvex-lens', -25, 0, {
          id: 'p5_lens',
          height: 190,
          thickness: 34,
          focalLength: 195,
          refractiveIndex: 1.52,
        }),
        createDefaultItem('white-screen', 260, 0, {
          id: 'p5_screen',
          height: 180,
        }),
      ],
    },
    {
      id: 'concave-lens',
      number: 6,
      title: 'Pembiasan pada Lensa Cekung',
      shortDesc: 'Lensa divergen menyebarkan berkas sinar dengan fokus maya di depan lensa.',
      principle:
        'Lensa cekung lebih tipis di bagian tengah sehingga sinar yang menembusnya dibiaskan menjauhi sumbu utama. Perpanjangan sinar maya berpotongan di titik F.',
      formula: 'f < 0 · 1/f = 1/s + 1/s′',
      recommendedAnalysis: {
        showFocalPoints: true,
        showPrincipalAxis: true,
      },
      items: [
        createDefaultItem('multi-ray', -270, 0, {
          id: 'p6_rays',
          angle: 0,
          rayCount: 7,
          beamWidth: 108,
          color: '#c084fc',
          range: 1300,
        }),
        createDefaultItem('biconcave-lens', -10, 0, {
          id: 'p6_lens',
          height: 190,
          thickness: 22,
          focalLength: 175,
          refractiveIndex: 1.52,
        }),
      ],
    },
    {
      id: 'image-formation',
      number: 7,
      title: 'Pembentukan Bayangan',
      shortDesc: 'Amati bayangan nyata/terbalik dari objek panah melalui lensa cembung.',
      principle:
        'Saat objek berada di luar titik fokus (s > f), lensa cembung membentuk bayangan nyata dan terbalik di sisi berlawanan sesuai rumus lensa tipis.',
      formula: '1/f = 1/s + 1/s′ · M = −s′/s',
      recommendedAnalysis: {
        showFocalPoints: true,
        showPrincipalAxis: true,
        showDistances: true,
      },
      items: [
        createDefaultItem('object-arrow', -215, -38, {
          id: 'p7_arrow',
          height: 76,
          tintColor: '#fb923c',
        }),
        createDefaultItem('biconvex-lens', 0, 0, {
          id: 'p7_lens',
          height: 185,
          thickness: 32,
          focalLength: 135,
          refractiveIndex: 1.55,
        }),
        createDefaultItem('laser-red', -215, -72, {
          id: 'p7_ray_top',
          angle: 0,
          color: '#ff5263',
          intensity: 0.9,
          range: 1100,
        }),
        createDefaultItem('laser-green', -215, -72, {
          id: 'p7_ray_center',
          angle: Math.atan2(72, 215),
          color: '#2eff78',
          intensity: 0.9,
          range: 1100,
        }),
        createDefaultItem('white-screen', 360, 0, {
          id: 'p7_screen',
          height: 240,
        }),
      ],
    },
    {
      id: 'dual-mirrors',
      number: 9,
      title: 'Dua Cermin Pantulan Berulang',
      shortDesc: 'Laser memantul berkali-kali di antara dua cermin sejajar.',
      principle:
        'Dua cermin yang saling berhadapan menciptakan lintasan pantulan ganda (multi-refleksi) seperti periskop atau rongga resonator laser.',
      formula: 'θᵢ = θᵣ (berulang pada tiap pantulan)',
      recommendedAnalysis: {
        showNormals: true,
        showAngles: true,
      },
      items: [
        createDefaultItem('laser-blue', -265, -95, {
          id: 'p9_laser',
          angle: degToRad(26),
          range: 1800,
        }),
        createDefaultItem('flat-mirror', 10, -108, {
          id: 'p9_m_top',
          length: 440,
          angle: degToRad(90),
        }),
        createDefaultItem('flat-mirror', 10, 96, {
          id: 'p9_m_bot',
          length: 440,
          angle: degToRad(-90),
        }),
      ],
    },
    {
      id: 'optical-fiber',
      number: 10,
      title: 'Serat Optik (TIR)',
      shortDesc: 'Cahaya terperangkap di dalam serat kaca melalui pemantulan internal total.',
      principle:
        'Ketika cahaya di dalam inti serat (n tinggi) mengenai dinding cladding dengan sudut lebih besar dari sudut kritis, seluruh cahaya dipantulkan kembali tanpa keluar.',
      formula: 'sin θc = n₂ / n₁',
      recommendedAnalysis: {
        showNormals: false,
        showAngles: false,
      },
      items: [
        createDefaultItem('laser-blue', -235, 22, {
          id: 'p10_laser',
          color: '#22d3ee',
          angle: degToRad(-38),
          range: 1600,
        }),
        createDefaultItem('optical-fiber', 5, 16, {
          id: 'p10_fiber',
          width: 390,
          height: 54,
          refractiveIndex: 1.72,
          bendAmount: -92,
        }),
        createDefaultItem('white-screen', 265, 20, {
          id: 'p10_screen',
          height: 150,
        }),
      ],
    },
  ].sort((a, b) => a.number - b.number);
}

/**
 * Hero title-screen showcase scene (vibrant white beam through triangular prism).
 */
export function buildShowcaseScene() {
  const presets = buildExperimentPresets();
  const prism = presets.find((p) => p.id === 'prism-rainbow')!;
  return prism.items;
}

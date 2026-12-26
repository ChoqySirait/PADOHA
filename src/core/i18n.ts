import {
  AntiAliasLevel,
  BloomLevel,
  DetailLevel,
  Locale,
  QualityPreset,
  TextScale,
} from '../config/graphics';

export interface Copy {
  readonly subtitle: string;
  readonly start: string;
  readonly settings: string;
  readonly about: string;
  readonly fullscreen: string;
  readonly exitFullscreen: string;
  readonly loading: string;
  readonly back: string;
  readonly resetDefaults: string;
  readonly playHint: string;
  readonly contextLost: string;
  readonly webgl2Missing: string;
  readonly keyHintsTitle: string;
  readonly keyHintsSettings: string;
  readonly tabGraphics: string;
  readonly tabComfort: string;
  readonly tabLanguage: string;
  readonly on: string;
  readonly off: string;
  readonly presetNames: Record<QualityPreset, string>;
  readonly detailNames: Record<DetailLevel, string>;
  readonly bloomNames: Record<BloomLevel, string>;
  readonly aaNames: Record<AntiAliasLevel, string>;
  readonly textScaleNames: Record<TextScale, string>;
  readonly localeNames: Record<Locale, string>;
  readonly options: Record<string, { readonly label: string; readonly desc: string }>;
  readonly aboutTitle: string;
  readonly aboutBody: readonly string[];
  readonly aboutCreditLabel: string;
}

const ID_COPY: Copy = {
  subtitle: 'Ikatan cahaya di atas kaldera',
  start: 'Mulai',
  settings: 'Pengaturan',
  about: 'Tentang',
  fullscreen: 'Layar Penuh',
  exitFullscreen: 'Keluar Layar Penuh',
  loading: 'Menyiapkan kaldera',
  back: 'Kembali',
  resetDefaults: 'Kembalikan Bawaan',
  playHint: 'Kembali ke judul',
  contextLost: 'Konteks grafis terputus. Menunggu pemulihan.',
  webgl2Missing:
    'Browser ini belum mendukung WebGL2. Silakan perbarui browser atau aktifkan akselerasi grafis untuk membuka PADOHA.',
  keyHintsTitle: '↑↓ Pilih · Enter Masuk · F Layar Penuh',
  keyHintsSettings: '↑↓ Pilih · ←→ Ubah · Tab Pindah Tab · Esc Kembali',
  tabGraphics: 'Grafis',
  tabComfort: 'Kenyamanan',
  tabLanguage: 'Bahasa',
  on: 'Aktif',
  off: 'Mati',
  presetNames: {
    auto: 'Otomatis',
    low: 'Rendah',
    medium: 'Sedang',
    high: 'Tinggi',
    ultra: 'Ultra',
    custom: 'Kustom',
  },
  detailNames: {
    low: 'Rendah',
    medium: 'Sedang',
    high: 'Tinggi',
    ultra: 'Ultra',
  },
  bloomNames: {
    off: 'Mati',
    low: 'Rendah',
    medium: 'Sedang',
    high: 'Tinggi',
  },
  aaNames: {
    off: 'Mati',
    'smaa-low': 'SMAA Rendah',
    'smaa-medium': 'SMAA Sedang',
    'smaa-high': 'SMAA Tinggi',
  },
  textScaleNames: {
    normal: 'Normal',
    large: 'Besar',
    xlarge: 'Sangat Besar',
  },
  localeNames: {
    id: 'Bahasa Indonesia',
    en: 'English',
  },
  options: {
    preset: {
      label: 'Preset Kualitas',
      desc: 'Mengatur skala resolusi, detail air, detail naga, bloom, anti-aliasing, dan bayangan sekaligus. Otomatis menurunkan beban secara bertahap bila laju frame melemah.',
    },
    renderScale: {
      label: 'Skala Resolusi',
      desc: 'Mengatur ketajaman penyangga render terhadap ukuran layar. Nilai lebih rendah meringankan beban GPU secara langsung.',
    },
    waterDetail: {
      label: 'Detail Air',
      desc: 'Mengatur kerapatan jaring ombak, jumlah oktaf noise, normal halus, dan sampel buih di sekeliling tubuh naga.',
    },
    dragonDetail: {
      label: 'Detail Naga',
      desc: 'Mengatur kehalusan silinder tubuh naga, jumlah sirip punggung, serta kerapatan dinding kaldera di kejauhan.',
    },
    bloom: {
      label: 'Bloom',
      desc: 'Menambahkan pendaran lembut hanya pada bara, pita cahaya, mata naga, dan pantulan matahari.',
    },
    antialias: {
      label: 'Anti-aliasing',
      desc: 'Menghaluskan tepi bergerigi pada siluet tanduk, sayap burung, dan garis cakrawala menggunakan SMAA.',
    },
    shadows: {
      label: 'Bayangan',
      desc: 'Menyiapkan anggaran bayangan tambahan untuk preset Tinggi dan Ultra. Dampaknya terlihat penuh saat sistem bayangan babak aktif.',
    },
    brightness: {
      label: 'Kecerahan',
      desc: 'Menyesuaikan paparan HDR sebelum pemetaan nada ACES. Perubahan langsung terlihat pada adegan di belakang menu.',
    },
    fov: {
      label: 'Bidang Pandang',
      desc: 'Mengatur sudut pandang kamera dalam derajat. Nilai lebih lebar memberi ruang lihat lebih luas di sekitar naga.',
    },
    fullscreen: {
      label: 'Layar Penuh',
      desc: 'Membuka atau menutup mode layar penuh browser. Dapat diakses kapan saja dengan tombol F.',
    },
    reducedMotion: {
      label: 'Kurangi Gerak',
      desc: 'Mengurangi ayunan kamera pada layar judul serta mempercepat transisi antarmuka agar lebih nyaman di mata.',
    },
    textScale: {
      label: 'Ukuran Teks',
      desc: 'Memperbesar ukuran teks antarmuka agar mudah dibaca dari jarak jauh atau di layar kecil.',
    },
    locale: {
      label: 'Bahasa',
      desc: 'Memilih bahasa teks pada layar judul, pengaturan, dan halaman tentang.',
    },
  },
  aboutTitle: 'Tentang PADOHA',
  aboutBody: [
    'Dalam salah satu versi mitologi penciptaan Batak, burung layang-layang (Layang-layang Mandi) diutus untuk mengikat Naga Padoha yang geliatnya mengguncang bumi.',
    'Cerita tersebut memiliki beberapa versi. PADOHA bukan satu-satunya versi maupun rujukan adat, melainkan tafsir bebas untuk membangun sebuah pengalaman terbang 3D di atas danau kaldera purba.',
    'Seluruh bentuk dunia, naga, ombak, dan efek cahaya dibuat secara prosedural menggunakan TypeScript, Three.js, dan GLSL.',
  ],
  aboutCreditLabel: 'Karya & Rekayasa',
};

const EN_COPY: Copy = {
  subtitle: 'A ribbon of light over the caldera',
  start: 'Start',
  settings: 'Settings',
  about: 'About',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit Fullscreen',
  loading: 'Preparing caldera',
  back: 'Back',
  resetDefaults: 'Reset Defaults',
  playHint: 'Return to title',
  contextLost: 'Graphics context lost. Waiting for recovery.',
  webgl2Missing:
    'This browser does not support WebGL2. Please update your browser or enable hardware acceleration to run PADOHA.',
  keyHintsTitle: '↑↓ Navigate · Enter Select · F Fullscreen',
  keyHintsSettings: '↑↓ Navigate · ←→ Adjust · Tab Switch Tab · Esc Back',
  tabGraphics: 'Graphics',
  tabComfort: 'Comfort',
  tabLanguage: 'Language',
  on: 'On',
  off: 'Off',
  presetNames: {
    auto: 'Auto',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    ultra: 'Ultra',
    custom: 'Custom',
  },
  detailNames: {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    ultra: 'Ultra',
  },
  bloomNames: {
    off: 'Off',
    low: 'Low',
    medium: 'Medium',
    high: 'High',
  },
  aaNames: {
    off: 'Off',
    'smaa-low': 'SMAA Low',
    'smaa-medium': 'SMAA Medium',
    'smaa-high': 'SMAA High',
  },
  textScaleNames: {
    normal: 'Normal',
    large: 'Large',
    xlarge: 'Extra Large',
  },
  localeNames: {
    id: 'Bahasa Indonesia',
    en: 'English',
  },
  options: {
    preset: {
      label: 'Quality Preset',
      desc: 'Sets render scale, water detail, dragon detail, bloom, anti-aliasing, and shadows together. Auto steps down gradually if frame time rises.',
    },
    renderScale: {
      label: 'Render Scale',
      desc: 'Controls internal drawing buffer sharpness relative to screen size. Lower values directly reduce GPU load.',
    },
    waterDetail: {
      label: 'Water Detail',
      desc: 'Controls wave mesh density, noise octaves, fine surface normals, and foam samples around the dragon body.',
    },
    dragonDetail: {
      label: 'Dragon Detail',
      desc: 'Controls dragon cylinder smoothness, dorsal spine count, and distant caldera terrain density.',
    },
    bloom: {
      label: 'Bloom',
      desc: 'Adds a restrained glow strictly to embers, the light ribbon, dragon eyes, and sun glints.',
    },
    antialias: {
      label: 'Anti-aliasing',
      desc: 'Smooths jagged silhouettes along the horns, swallow wings, and horizon ridge using SMAA.',
    },
    shadows: {
      label: 'Shadows',
      desc: 'Reserves shadow quality budget for High and Ultra presets. Full effect applies as shadow stages come online.',
    },
    brightness: {
      label: 'Brightness',
      desc: 'Adjusts HDR exposure before ACES Filmic tone mapping. Updates immediately on the live scene behind the menu.',
    },
    fov: {
      label: 'Field of View',
      desc: 'Adjusts the camera lens angle in degrees. Higher values open a wider view around the dragon.',
    },
    fullscreen: {
      label: 'Fullscreen',
      desc: 'Enters or exits browser fullscreen mode. Available anytime with the F key.',
    },
    reducedMotion: {
      label: 'Reduced Motion',
      desc: 'Softens title camera drift and shortens interface transitions for greater visual comfort.',
    },
    textScale: {
      label: 'Text Size',
      desc: 'Increases interface typography scale for easier reading on small displays or from a distance.',
    },
    locale: {
      label: 'Language',
      desc: 'Switches visible copy across the title screen, settings menu, and about screen.',
    },
  },
  aboutTitle: 'About PADOHA',
  aboutBody: [
    'In one version of Batak creation mythology, a swallow (Layang-layang Mandi) is sent to bind Naga Padoha, the serpent whose stirring shakes the earth.',
    'Multiple versions of this myth exist. PADOHA is not the sole version or a cultural reference, but a free creative interpretation built as a 3D flight experience above an ancient caldera lake.',
    'Every mesh, wave, scale, and atmospheric shader is generated procedurally with TypeScript, Three.js, and GLSL.',
  ],
  aboutCreditLabel: 'Created & Engineered by',
};

export function getCopy(locale: Locale): Copy {
  return locale === 'en' ? EN_COPY : ID_COPY;
}

import { ActId, Difficulty } from '../config/acts';
import {
  AntiAliasLevel,
  BloomLevel,
  DetailLevel,
  Locale,
  QualityPreset,
  TextScale,
} from '../config/graphics';

export interface HudCopy {
  readonly steer: string;
  readonly steerPad: string;
  readonly steerTouch: string;
  readonly boost: string;
  readonly boostPad: string;
  readonly boostTouch: string;
  readonly wind: string;
  readonly guard: string;
  readonly guardPad: string;
  readonly guardTouch: string;
  readonly knot: string;
  readonly quakeHint: string;
  readonly tailHint: string;
  readonly vortexHint: string;
  readonly geyserHint: string;
  readonly gateHint: string;
  readonly hornHint: string;
  readonly calloutPerfect: string;
  readonly calloutNearMiss: string;
  readonly calloutSlip: string;
  readonly knots: string;
  readonly feathers: string;
  readonly windMeter: string;
  readonly bound: readonly string[];
  readonly won: string;
  readonly lost: string;
  readonly lanternsLitNote: string;
  readonly time: string;
  readonly hits: string;
  readonly perfectParries: string;
  readonly nearMisses: string;
  readonly unbrokenBindings: string;
  readonly newRecord: string;
  readonly bestRecord: string;
  readonly again: string;
  readonly toTitle: string;
}

export interface DifficultyCopy {
  readonly name: string;
  readonly desc: string;
  readonly locked: string;
}

export interface ActCopy {
  readonly name: string;
  readonly line: string;
}

export interface Copy {
  readonly subtitle: string;
  readonly start: string;
  readonly continueAct: (name: string) => string;
  readonly newGame: string;
  readonly acts: Readonly<Record<ActId, ActCopy>>;
  readonly difficulties: Readonly<Record<Difficulty, DifficultyCopy>>;
  readonly rotatePrompt: string;
  readonly touchBoost: string;
  readonly touchDash: string;
  readonly touchGuard: string;
  readonly touchGust: string;
  readonly touchBlaze: string;
  readonly settings: string;
  readonly about: string;
  readonly fullscreen: string;
  readonly exitFullscreen: string;
  readonly loading: string;
  readonly loadingStages: {
    readonly init: string;
    readonly fonts: string;
    readonly world: string;
    readonly shaders: string;
    readonly warmup: string;
    readonly ready: string;
  };
  readonly debugCopyReport: string;
  readonly debugCopied: string;
  readonly back: string;
  readonly resetDefaults: string;
  readonly playHint: string;
  readonly pauseTitle: string;
  readonly resume: string;
  readonly photoMode: string;
  readonly photoSave: string;
  readonly photoSaved: string;
  readonly photoToggleBar: string;
  readonly photoBack: string;
  readonly restart: string;
  readonly quitToTitle: string;
  readonly contextLost: string;
  readonly webgl2Missing: string;
  readonly keyHintsTitle: string;
  readonly keyHintsSettings: string;
  readonly tabGraphics: string;
  readonly tabSound: string;
  readonly tabControls: string;
  readonly tabComfort: string;
  readonly hud: HudCopy;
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
  continueAct: (name) => `Lanjutkan (${name})`,
  newGame: 'Mulai baru',
  acts: {
    1: { name: 'Turun', line: 'Ikuti tujuh gerbang cahaya di atas danau tenang.' },
    2: { name: 'Badai', line: 'Ikat tubuh naga sebelum amarahnya menelan langit.' },
    3: { name: 'Kaldera', line: 'Di atas bara purba, kunci seluruh ikatan dan tembus tanduknya.' },
    4: { name: 'Daratan', line: 'Bumi naik dari dalam air. Nyalakan kembali lentera para nelayan.' },
  },
  difficulties: {
    relaxed: { name: 'Santai', desc: '8 bulu · tanda lebih lama', locked: '' },
    normal: { name: 'Normal', desc: '5 bulu · seimbang', locked: '' },
    wrath: { name: 'Murka', desc: '3 bulu · tanda lebih cepat', locked: 'Tamatkan sekali untuk membuka' },
  },
  rotatePrompt: 'Putar ponsel ke posisi mendatar',
  touchBoost: 'Boost',
  touchDash: 'Lesat',
  touchGuard: 'Kibas',
  touchGust: 'Hembus',
  touchBlaze: 'Nyala',
  settings: 'Pengaturan',
  about: 'Tentang',
  fullscreen: 'Layar Penuh',
  exitFullscreen: 'Keluar Layar Penuh',
  loading: 'Menyiapkan kaldera',
  loadingStages: {
    init: 'Memulai',
    fonts: 'Memuat huruf',
    world: 'Membangun kaldera',
    shaders: 'Menyiapkan shader',
    warmup: 'Memanaskan adegan',
    ready: 'Siap',
  },
  debugCopyReport: 'Salin laporan',
  debugCopied: 'Tersalin',
  back: 'Kembali',
  resetDefaults: 'Kembalikan Bawaan',
  playHint: 'Jeda',
  pauseTitle: 'Jeda',
  resume: 'Lanjut',
  photoMode: 'Foto',
  photoSave: 'Simpan',
  photoSaved: 'Tersimpan',
  photoToggleBar: 'Sembunyikan baris',
  photoBack: 'Kembali',
  restart: 'Ulangi',
  quitToTitle: 'Keluar ke judul',
  contextLost: 'Konteks grafis terputus. Menunggu pemulihan.',
  webgl2Missing:
    'Browser ini belum mendukung WebGL2. Silakan perbarui browser atau aktifkan akselerasi grafis untuk membuka PADOHA.',
  keyHintsTitle: '↑↓ Pilih · Enter Masuk · F Layar Penuh',
  keyHintsSettings: '↑↓ Pilih · ←→ Ubah · Tab Pindah Tab · Esc Kembali',
  tabGraphics: 'Grafis',
  tabSound: 'Suara',
  tabControls: 'Kendali',
  hud: {
    steer: 'Gerakkan mouse atau WASD untuk terbang',
    steerPad: 'Gunakan stik kiri untuk terbang',
    steerTouch: 'Geser jempol kiri untuk terbang',
    boost: 'Tahan klik kiri atau Shift untuk melaju',
    boostPad: 'Tahan RT untuk melaju',
    boostTouch: 'Tahan Boost untuk melaju',
    wind: 'Terbang rendah di atas air mengisi Angin lebih cepat',
    guard: 'Klik kanan atau E tepat saat bola api datang untuk memantulkannya',
    guardPad: 'Tekan X tepat saat bola api datang untuk memantulkannya',
    guardTouch: 'Tekan Kibas tepat saat bola api datang untuk memantulkannya',
    knot: 'Dekati cincin cahaya, lalu tahan boost untuk melilit',
    quakeHint: 'Naik! Gelombang datang',
    tailHint: 'Awas ekor, naik atau Lesat',
    vortexHint: 'Tahan boost untuk lolos dari pusaran',
    geyserHint: 'Terbang di tepi semburan untuk terangkat',
    gateHint: 'Terbang menembus gerbang cahaya',
    hornHint: 'Lesat menembus celah tanduk',
    calloutPerfect: 'Tepat!',
    calloutNearMiss: 'Nyaris!',
    calloutSlip: 'Lepas!',
    knots: 'Ikatan',
    feathers: 'Bulu',
    windMeter: 'Angin',
    bound: ['Ikatan pertama terkunci', 'Ikatan kedua terkunci', 'Ikatan ketiga terkunci', 'Naga Padoha terikat'],
    won: 'Bumi kembali tenang',
    lost: 'Cahayamu padam',
    lanternsLitNote: 'Danau kembali terang',
    time: 'Waktu',
    hits: 'Luka',
    perfectParries: 'Tangkisan tepat',
    nearMisses: 'Nyaris kena',
    unbrokenBindings: 'Lilitan tanpa putus',
    newRecord: 'Rekor baru',
    bestRecord: 'Terbaik',
    again: 'Terbang lagi',
    toTitle: 'Kembali ke judul',
  },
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
      desc: 'Mengatur skala resolusi, detail air, detail naga, bloom, anti-aliasing, dan pantulan sekaligus. Otomatis menurunkan beban secara bertahap bila laju frame melemah.',
    },
    renderScale: {
      label: 'Skala Resolusi',
      desc: 'Mengatur ketajaman penyangga render terhadap ukuran layar. Nilai lebih rendah meringankan beban GPU secara langsung.',
    },
    waterDetail: {
      label: 'Detail Air',
      desc: 'Mengatur kerapatan jaring ombak, riak halus, kepadatan partikel, dan ketajaman pantulan.',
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
    reflections: {
      label: 'Pantulan Air',
      desc: 'Memantulkan naga, langit, dan tebing di permukaan air secara langsung. Efek paling terasa, juga paling berat bagi GPU.',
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
    volume: { label: 'Volume Utama', desc: 'Mengatur seluruh suara permainan.' },
    musicVolume: { label: 'Musik', desc: 'Dengung, gendang, dan gong yang mengikuti ketegangan pertarungan.' },
    effectsVolume: { label: 'Efek dan Alam', desc: 'Angin, ombak, raungan naga, api, dan cipratan air.' },
    sensitivity: { label: 'Sensitivitas', desc: 'Seberapa tajam burung berbelok mengikuti gerakan mouse, stik, atau jari.' },
    invertY: { label: 'Balik Sumbu Y', desc: 'Membalik arah naik dan turun seperti tuas pesawat.' },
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
  continueAct: (name) => `Continue (${name})`,
  newGame: 'New game',
  acts: {
    1: { name: 'Descent', line: 'Follow seven rings of light above the calm lake.' },
    2: { name: 'Storm', line: 'Bind the serpent before its wrath consumes the sky.' },
    3: { name: 'Caldera', line: 'Above ancient embers, lock every knot and strike between the horns.' },
    4: { name: 'Land', line: 'The earth rises from the water. Relight the fishermen\'s lanterns.' },
  },
  difficulties: {
    relaxed: { name: 'Relaxed', desc: '8 feathers · longer telegraphs', locked: '' },
    normal: { name: 'Normal', desc: '5 feathers · balanced', locked: '' },
    wrath: { name: 'Wrath', desc: '3 feathers · faster telegraphs', locked: 'Finish once to unlock' },
  },
  rotatePrompt: 'Rotate your phone to landscape',
  touchBoost: 'Boost',
  touchDash: 'Dash',
  touchGuard: 'Guard',
  touchGust: 'Gust',
  touchBlaze: 'Blaze',
  settings: 'Settings',
  about: 'About',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit Fullscreen',
  loading: 'Preparing caldera',
  loadingStages: {
    init: 'Starting',
    fonts: 'Loading fonts',
    world: 'Building caldera',
    shaders: 'Preparing shaders',
    warmup: 'Warming up scene',
    ready: 'Ready',
  },
  debugCopyReport: 'Copy report',
  debugCopied: 'Copied',
  back: 'Back',
  resetDefaults: 'Reset Defaults',
  playHint: 'Pause',
  pauseTitle: 'Paused',
  resume: 'Resume',
  photoMode: 'Photo',
  photoSave: 'Save',
  photoSaved: 'Saved',
  photoToggleBar: 'Hide bar',
  photoBack: 'Back',
  restart: 'Restart',
  quitToTitle: 'Quit to title',
  contextLost: 'Graphics context lost. Waiting for recovery.',
  webgl2Missing:
    'This browser does not support WebGL2. Please update your browser or enable hardware acceleration to run PADOHA.',
  keyHintsTitle: '↑↓ Navigate · Enter Select · F Fullscreen',
  keyHintsSettings: '↑↓ Navigate · ←→ Adjust · Tab Switch Tab · Esc Back',
  tabGraphics: 'Graphics',
  tabSound: 'Sound',
  tabControls: 'Controls',
  hud: {
    steer: 'Move the mouse or use WASD to fly',
    steerPad: 'Use the left stick to fly',
    steerTouch: 'Drag your left thumb to fly',
    boost: 'Hold left click or Shift to boost',
    boostPad: 'Hold RT to boost',
    boostTouch: 'Hold Boost to accelerate',
    wind: 'Skim low over the water to refill Wind faster',
    guard: 'Right click or press E as a fireball arrives to deflect it',
    guardPad: 'Press X as a fireball arrives to deflect it',
    guardTouch: 'Tap Guard as a fireball arrives to deflect it',
    knot: 'Approach a ring of light, then hold boost to wind around it',
    quakeHint: 'Climb! Shockwave incoming',
    tailHint: 'Watch the tail, climb or Dash',
    vortexHint: 'Hold boost to escape the vortex',
    geyserHint: 'Fly along the rim of a magma geyser to ride the updraft',
    gateHint: 'Fly through the ring of light',
    hornHint: 'Dash through the gap between the horns',
    calloutPerfect: 'Perfect!',
    calloutNearMiss: 'Close!',
    calloutSlip: 'Slipped!',
    knots: 'Knots',
    feathers: 'Feathers',
    windMeter: 'Wind',
    bound: ['First knot locked', 'Second knot locked', 'Third knot locked', 'Naga Padoha is bound'],
    won: 'The earth is still again',
    lost: 'Your light has gone out',
    lanternsLitNote: 'The lake shines again',
    time: 'Time',
    hits: 'Hits',
    perfectParries: 'Perfect parries',
    nearMisses: 'Close calls',
    unbrokenBindings: 'Unbroken windings',
    newRecord: 'New record',
    bestRecord: 'Best',
    again: 'Fly again',
    toTitle: 'Back to title',
  },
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
      desc: 'Sets render scale, water detail, dragon detail, bloom, anti-aliasing, and reflections together. Auto steps down gradually if frame time rises.',
    },
    renderScale: {
      label: 'Render Scale',
      desc: 'Controls internal drawing buffer sharpness relative to screen size. Lower values directly reduce GPU load.',
    },
    waterDetail: {
      label: 'Water Detail',
      desc: 'Controls wave mesh density, fine ripples, particle density, and reflection sharpness.',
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
    reflections: {
      label: 'Water Reflections',
      desc: 'Mirrors the dragon, sky, and cliffs on the water in real time. The most visible effect, and the heaviest on the GPU.',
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
    volume: { label: 'Master Volume', desc: 'Controls every sound in the game.' },
    musicVolume: { label: 'Music', desc: 'Drones, drums, and gongs that follow the tension of the fight.' },
    effectsVolume: { label: 'Effects and Nature', desc: 'Wind, waves, the dragon, fire, and splashes.' },
    sensitivity: { label: 'Sensitivity', desc: 'How sharply the bird turns with the mouse, stick, or finger.' },
    invertY: { label: 'Invert Y Axis', desc: 'Swaps up and down, like an aircraft stick.' },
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

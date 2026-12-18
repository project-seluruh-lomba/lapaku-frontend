export type DemoCategory = {
  id: string;
  name: string;
  icon: 'coffee' | 'shirt' | 'home' | 'sparkles' | 'food' | 'flower' | 'plant' | 'tools' | 'all' | 'grid';
  tint: string;
};

export type DemoShop = {
  id: string;
  name: string;
  slug: string;
  description: string;
  productCount: number;
  image: string;
};

export type DemoProduct = {
  id: string;
  shopId: string;
  shopSlug: string;
  shopName: string;
  name: string;
  category: string;
  /** Harga normal. Harga Flash Sale dihitung kartu dari discountPercent. */
  price: number;
  /** Persen diskon Flash Sale (0–100); hanya terisi pada produk flash sale. */
  discountPercent?: number;
  /** Batas akhir Flash Sale (ISO dari server); lewat dari ini diskon tidak berlaku lagi. */
  flashSaleEndsAt?: string;
  /** Harga jual efektif dari server (sudah diskon); bila ada, dipakai kartu/keranjang/checkout apa adanya. */
  effectivePrice?: number;
  stock: number;
  stockUnit: string;
  minStock: number;
  ratingAvg: number;
  ratingCount: number;
  /** Jumlah terjual (untuk baris rating kartu produk, mis. "5,3rb+ terjual"). */
  soldCount: number;
  ratingDistribution: [number, number, number, number, number];
  image: string;
  gallery: string[];
  description: string;
};

export type DemoReview = {
  id: string;
  productId: string;
  maskedName: string;
  stars: number;
  text: string;
  image?: string;
  timeLabel: string;
};

export const categories: DemoCategory[] = [
  { id: 'minuman', name: 'Minuman', icon: 'coffee', tint: '#DCE8DC' },
  { id: 'makanan', name: 'Makanan', icon: 'food', tint: '#F6E3CE' },
  { id: 'fashion', name: 'Fashion', icon: 'shirt', tint: '#DCE9F2' },
  { id: 'rumah', name: 'Rumah Tangga', icon: 'home', tint: '#F7ECD2' },
  { id: 'kecantikan', name: 'Kecantikan', icon: 'sparkles', tint: '#FBE3E8' },
  { id: 'kerajinan', name: 'Kerajinan', icon: 'flower', tint: '#E6E1F2' },
  { id: 'semua', name: 'Semua', icon: 'all', tint: '#EDEAE2' },
];

export const shops: DemoShop[] = [
  {
    id: 's1',
    name: 'Kopi Nusantara Lestari',
    slug: 'kopi-nusantara-lestari',
    description: 'Kedai kopi yang menyediakan biji kopi single origin dari petani Gayo, Lampung, dan Toraja.',
    productCount: 2,
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 's2',
    name: 'Keripik Tempe Mbok Nem',
    slug: 'keripik-tempe-mbok-nem',
    description: 'Camilan keripik tempe dan pisang dengan resep keluarga, digoreng harian tanpa pengawet.',
    productCount: 2,
    image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 's3',
    name: 'Batik Sekar Wangi',
    slug: 'batik-sekar-wangi',
    description: 'Pengrajin batik tulis dan cap dengan motif tradisional Solo, menerima pesanan seragam dan kain panjang.',
    productCount: 4,
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=80',
  },
];

// Tanpa foto contoh acak: data demo lama tidak lagi memuat URL foto acak
// (foto jalanan & lain-lain yang tidak relevan dengan produk). Komponen
// menampilkan placeholder netral bila URL kosong.
const img = (_seed: string) => '';

export const products: DemoProduct[] = [
  {
    id: '1',
    shopId: 's1',
    shopSlug: 'kopi-nusantara-lestari',
    shopName: 'Kopi Nusantara Lestari',
    name: 'Kopi Susu Gula Aren 250ml',
    category: 'Minuman',
    price: 22000,
    discountPercent: 30,
    stock: 48,
    stockUnit: 'botol',
    minStock: 6,
    ratingAvg: 4.9,
    ratingCount: 128,
    soldCount: 5250,
    ratingDistribution: [112, 11, 3, 1, 1],
    image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=700&q=80',
    gallery: [img('kopisusu-a'), img('kopisusu-b'), img('kopisusu-c')],
    description:
      'Kopi susu gula aren dari biji arabika pilihan, diseduh segar setiap pagi. Manisnya pas, kopinya terasa — cocok untuk menemani kerja atau bersantai sore.',
  },
  {
    id: '2',
    shopId: 's2',
    shopSlug: 'keripik-tempe-mbok-nem',
    shopName: 'Keripik Tempe Mbok Nem',
    name: 'Keripik Singkong Balado 200g',
    category: 'Makanan',
    price: 18000,
    stock: 5,
    stockUnit: 'kemasan',
    minStock: 8,
    ratingAvg: 4.7,
    ratingCount: 84,
    soldCount: 2100,
    ratingDistribution: [66, 12, 4, 1, 1],
    image: img('keripik-a'),
    gallery: [img('keripik-a'), img('keripik-b'), img('keripik-c')],
    description:
      'Keripik singkong tipis renyah dengan bumbu balado pedas manis. Tanpa pengawet, digoreng dalam minyak segar setiap batch.',
  },
  {
    id: '3',
    shopId: 's3',
    shopSlug: 'batik-sekar-wangi',
    shopName: 'Batik Sekar Wangi',
    name: 'Kotak Penyimpanan Anyaman Pandan',
    category: 'Kerajinan',
    price: 65000,
    discountPercent: 20,
    stock: 12,
    stockUnit: 'pcs',
    minStock: 3,
    ratingAvg: 4.8,
    ratingCount: 45,
    soldCount: 980,
    ratingDistribution: [36, 7, 1, 1, 0],
    image: img('anyaman-a'),
    gallery: [img('anyaman-a'), img('anyaman-b'), img('anyaman-c')],
    description:
      'Kotak penyimpanan anyaman pandan asli buatan pengrajin perempuan di Jawa Barat. Kuat, ringan, dan mempercantik sudut rumah.',
  },
  {
    id: '4',
    shopId: 's3',
    shopSlug: 'batik-sekar-wangi',
    shopName: 'Batik Sekar Wangi',
    name: 'Kemeja Linen Polos Pria',
    category: 'Fashion',
    price: 129000,
    stock: 20,
    stockUnit: 'pcs',
    minStock: 4,
    ratingAvg: 4.6,
    ratingCount: 63,
    soldCount: 3400,
    ratingDistribution: [45, 12, 4, 1, 1],
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=80',
    gallery: [img('kemeja-a'), img('kemeja-b'), img('kemeja-c')],
    description:
      'Kemeja linen adem, potongan regular, cocok untuk harian maupun acara semi-formal. Tersedia ukuran M–XL.',
  },
  {
    id: '5',
    shopId: 's1',
    shopSlug: 'kopi-nusantara-lestari',
    shopName: 'Kopi Nusantara Lestari',
    name: 'Biji Kopi Arabika Gayo 200g',
    category: 'Minuman',
    price: 85000,
    stock: 0,
    stockUnit: 'kemasan',
    minStock: 5,
    ratingAvg: 4.9,
    ratingCount: 212,
    soldCount: 6100,
    ratingDistribution: [190, 15, 5, 1, 1],
    image: img('bijikopi-a'),
    gallery: [img('bijikopi-a'), img('bijikopi-b'), img('bijikopi-c')],
    description:
      'Biji kopi arabika dataran Gayo, sangrai medium,aroma cokelat dan jeruk yang halus. Disangrai dalam batch kecil setiap minggu.',
  },
  {
    id: '6',
    shopId: 's2',
    shopSlug: 'keripik-tempe-mbok-nem',
    shopName: 'Keripik Tempe Mbok Nem',
    name: 'Sambal Bawang Rumahan 150ml',
    category: 'Makanan',
    price: 25000,
    discountPercent: 40,
    stock: 34,
    stockUnit: 'botol',
    minStock: 6,
    ratingAvg: 4.8,
    ratingCount: 97,
    soldCount: 2750,
    ratingDistribution: [80, 12, 3, 1, 1],
    image: img('sambal-a'),
    gallery: [img('sambal-a'), img('sambal-b'), img('sambal-c')],
    description:
      'Sambal bawang segar tanpa pengawet, pedasnya nendang tapi tetap nyaman. Tahan hingga 14 hari di kulkas.',
  },
  {
    id: '7',
    shopId: 's3',
    shopSlug: 'batik-sekar-wangi',
    shopName: 'Batik Sekar Wangi',
    name: 'Vas Bunga Kayu Jati Mini',
    category: 'Kerajinan',
    price: 48000,
    stock: 9,
    stockUnit: 'pcs',
    minStock: 3,
    ratingAvg: 4.7,
    ratingCount: 38,
    soldCount: 640,
    ratingDistribution: [29, 6, 2, 0, 1],
    image: img('vas-a'),
    gallery: [img('vas-a'), img('vas-b'), img('vas-c')],
    description:
      'Vas mini dari kayu jati solid dengan finishing minyak alami. Untuk bunga kering atau dekorasi meja kerja.',
  },
  {
    id: '8',
    shopId: 's3',
    shopSlug: 'batik-sekar-wangi',
    shopName: 'Batik Sekar Wangi',
    name: 'Tas Selempang Kanvas Kecil',
    category: 'Fashion',
    price: 99000,
    discountPercent: 30,
    stock: 15,
    stockUnit: 'pcs',
    minStock: 4,
    ratingAvg: 0,
    ratingCount: 0,
    soldCount: 1850,
    ratingDistribution: [0, 0, 0, 0, 0],
    image: img('taskanvas-a'),
    gallery: [img('taskanvas-a'), img('taskanvas-b'), img('taskanvas-c')],
    description:
      'Tas selempang kanvas ringan dengan dua kantong depan. Pas untuk membawa ponsel, dompet, dan barang kecil lainnya.',
  },
];

export const reviews: DemoReview[] = [
  {
    id: 'r1',
    productId: '1',
    maskedName: 'Rina S.',
    stars: 5,
    text: 'Segar banget, kopinya berasa dan manis gula arennya pas. Sudah langganan tiap minggu!',
    image: img('review-kopi-1'),
    timeLabel: '2 hari lalu',
  },
  {
    id: 'r2',
    productId: '1',
    maskedName: 'Andi P.',
    stars: 5,
    text: 'Pengiriman rapi pakai dus, rasa konsisten dengan kunjungan sebelumnya. Recommended.',
    timeLabel: '1 minggu lalu',
  },
  {
    id: 'r3',
    productId: '1',
    maskedName: 'Maya L.',
    stars: 4,
    text: 'Enak, tapi buat saya kurang manis sedikit. Lainnya oke semua, bakal pesan lagi.',
    image: img('review-kopi-3'),
    timeLabel: '2 minggu lalu',
  },
  {
    id: 'r4',
    productId: '2',
    maskedName: 'Budi H.',
    stars: 5,
    text: 'Renyah dan baladonya nendang. Anak-anak sampai rebutan, pasti pesan ulang.',
    timeLabel: '3 hari lalu',
  },
  {
    id: 'r5',
    productId: '3',
    maskedName: 'Sari W.',
    stars: 5,
    text: 'Anyamannya rapi dan kokoh, foto sesuai aslinya. Ruang tamu jadi lebih hangat.',
    image: img('review-anyaman-5'),
    timeLabel: '5 hari lalu',
  },
];

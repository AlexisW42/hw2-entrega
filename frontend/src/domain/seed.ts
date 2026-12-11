import type { Product, Stand, User } from './types'

export const DEFAULT_RATE_VES_PER_USD = 42.8

export const DEMO_USERS: User[] = [
  { id: 'u-ana', name: 'Ana Rojas', email: 'ana@iw.feria', role: 'emprendedor', standId: 's-cafe', initials: 'AR' },
  { id: 'u-luis', name: 'Luis Paredes', email: 'luis@iw.feria', role: 'emprendedor', standId: 's-dulce', initials: 'LP' },
  { id: 'u-maria', name: 'María Silva', email: 'maria@iw.feria', role: 'emprendedor', standId: 's-tech', initials: 'MS' },
  { id: 'u-jose', name: 'José León', email: 'jose@iw.feria', role: 'emprendedor', standId: 's-arte', initials: 'JL' },
  { id: 'u-carlos', name: 'Carlos Méndez', email: 'carlos@iw.feria', role: 'organizador', initials: 'CM' },
]

export const STANDS: Stand[] = [
  {
    id: 's-cafe',
    name: 'Café Andino',
    ownerName: 'Ana Rojas',
    category: 'Café de especialidad',
    tagline: 'Grano de altura, tostado en casa.',
    emoji: '☕',
    accent: '#FF5A1F',
    qrCode: 'cafe-andino',
    status: 'open',
  },
  {
    id: 's-dulce',
    name: 'Dulce Tropa',
    ownerName: 'Luis Paredes',
    category: 'Repostería artesanal',
    tagline: 'Lo dulce que se comparte.',
    emoji: '🍰',
    accent: '#D6336C',
    qrCode: 'dulce-tropa',
    status: 'open',
  },
  {
    id: 's-tech',
    name: 'TecnoExpress',
    ownerName: 'María Silva',
    category: 'Accesorios tech',
    tagline: 'Carga, conecta y sigue.',
    emoji: '🎧',
    accent: '#2F4BFF',
    qrCode: 'tecno-express',
    status: 'open',
  },
  {
    id: 's-arte',
    name: 'Arte Manos',
    ownerName: 'José León',
    category: 'Artesanía local',
    tagline: 'Hecho a mano, hecho aquí.',
    emoji: '🧶',
    accent: '#1F9D57',
    qrCode: 'arte-manos',
    status: 'open',
  },
]

export const P = (
  id: string,
  standId: string,
  name: string,
  description: string,
  priceUsd: number,
  stock: number,
  emoji: string,
  lowStockThreshold = 5,
): Product => ({
  id,
  standId,
  name,
  description,
  priceUsd,
  stock,
  lowStockThreshold,
  active: true,
  category: '',
  emoji,
})

export const PRODUCTS: Product[] = [
  P('p-cafe-1', 's-cafe', 'Café de la casa', 'Espresso doble con grano de altura.', 2.5, 40, '☕'),
  P('p-cafe-2', 's-cafe', 'Capuchino', 'Leche vaporizada y crema.', 3.5, 24, '☕'),
  P('p-cafe-3', 's-cafe', 'Cold brew', 'Extracción en frío 18 horas.', 4, 12, '🧊'),
  P('p-cafe-4', 's-cafe', 'Croissant', 'Hojaldre de mantequilla.', 2.2, 18, '🥐'),
  P('p-cafe-5', 's-cafe', 'Té chai', 'Especias y leche.', 3, 0, '🫖'),
  P('p-cafe-6', 's-cafe', 'Brownie', 'Chocolate 70% y nueces.', 2.8, 4, '🍫'),

  P('p-dulce-1', 's-dulce', 'Torta de zanahoria', 'Porción con frosting de queso crema.', 4.5, 10, '🥕'),
  P('p-dulce-2', 's-dulce', 'Galletas de avena', 'Pack de 3, sin azúcar añadida.', 1.5, 30, '🍪'),
  P('p-dulce-3', 's-dulce', 'Cheesecake', 'Base de galleta y frutos rojos.', 5, 6, '🍰'),
  P('p-dulce-4', 's-dulce', 'Brownie vegano', 'Sin lácteos ni huevo.', 3, 0, '🍫'),
  P('p-dulce-5', 's-dulce', 'Alfajor', 'Dulce de leche artesanal.', 1.2, 25, '🥮'),

  P('p-tech-1', 's-tech', 'Audífonos BT', 'Bluetooth 5.3, 20 h de batería.', 18, 8, '🎧'),
  P('p-tech-2', 's-tech', 'Cargador USB-C', 'Carga rápida 65 W.', 9.5, 15, '🔌'),
  P('p-tech-3', 's-tech', 'Power bank', '10.000 mAh, doble puerto.', 25, 5, '🔋'),
  P('p-tech-4', 's-tech', 'Cable Lightning', 'Reforzado, 1 m.', 6, 20, '🔗'),
  P('p-tech-5', 's-tech', 'Mouse inalámbrico', 'Silencioso, 2.4 GHz.', 12, 0, '🖱️'),
  P('p-tech-6', 's-tech', 'Sticker pack', '6 calcomanías IW.', 2, 50, '✨'),

  P('p-arte-1', 's-arte', 'Pulsera de hilo', 'Tejida a mano, ajustable.', 3.5, 22, '🧵'),
  P('p-arte-2', 's-arte', 'Aretes de resina', 'Diseño botánico.', 7, 10, '🌸'),
  P('p-arte-3', 's-arte', 'Tote bag', 'Algodón orgánico serigrafiado.', 12, 6, '👜'),
  P('p-arte-4', 's-arte', 'Llavero macramé', 'Nudo artesanal.', 2.5, 18, '🔑'),
  P('p-arte-5', 's-arte', 'Cuadro mini', 'Ilustración original.', 15, 3, '🖼️'),
  P('p-arte-6', 's-arte', 'Vela aromática', 'Cera de soya, lavanda.', 8, 9, '🕯️'),
]

export const DEMO_ACCOUNTS = {
  organizer: DEMO_USERS.find((u) => u.role === 'organizador')!,
  entrepreneurs: DEMO_USERS.filter((u) => u.role === 'emprendedor'),
}

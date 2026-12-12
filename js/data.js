// Categorias, lavagem, status e perfil padrão

// slot = onde a peça "vai" no avatar
export const CATEGORIAS = [
  { id: 'camisetas', nome: 'Camisetas', emoji: '👕', slot: 'top', len: 55, fit: 'justo' },
  { id: 'blusas', nome: 'Blusas', emoji: '👚', slot: 'top', len: 55, fit: 'justo' },
  { id: 'casacos', nome: 'Casacos', emoji: '🧥', slot: 'outer', len: 62, fit: 'solto' },
  { id: 'calcas', nome: 'Calças', emoji: '👖', slot: 'bottom', len: 100, fit: 'justo' },
  { id: 'shorts', nome: 'Shorts', emoji: '🩳', slot: 'bottom', len: 12, fit: 'justo' },
  { id: 'saias', nome: 'Saias', emoji: '💃', slot: 'bottom', len: 38, fit: 'evase' },
  { id: 'vestidos', nome: 'Vestidos', emoji: '👗', slot: 'dress', len: 45, fit: 'evase' },
  { id: 'sapatos', nome: 'Sapatos', emoji: '👠', slot: 'shoes', len: 0, fit: 'justo' },
  { id: 'bolsas', nome: 'Bolsas', emoji: '👜', slot: 'bag', len: 0, fit: 'justo' },
  { id: 'acessorios', nome: 'Acessórios', emoji: '💍', slot: null, len: 0, fit: 'justo' },
];
export const catById = (id) => CATEGORIAS.find(c => c.id === id) || CATEGORIAS[0];

export const SLOTS = [
  { id: 'top', nome: 'Parte de cima', cats: ['camisetas', 'blusas'] },
  { id: 'outer', nome: 'Casaco', cats: ['casacos'] },
  { id: 'bottom', nome: 'Parte de baixo', cats: ['calcas', 'shorts', 'saias'] },
  { id: 'dress', nome: 'Vestido', cats: ['vestidos'] },
  { id: 'shoes', nome: 'Sapato', cats: ['sapatos'] },
  { id: 'bag', nome: 'Bolsa', cats: ['bolsas'] },
];

export const GRUPOS = [
  { id: 'brancas', nome: 'Brancas', emoji: '🤍', dica: 'água fria/morna' },
  { id: 'pretas', nome: 'Pretas', emoji: '🖤', dica: 'vira do avesso, água fria' },
  { id: 'coloridas', nome: 'Coloridas', emoji: '🌈', dica: 'água fria' },
];

export const STATUS = [
  { id: 'limpa', nome: 'Pronta', emoji: '✨' },
  { id: 'suja', nome: 'Pra lavar', emoji: '🧺' },
  { id: 'lavando', nome: 'Lavando', emoji: '🫧' },
];

export const FITS = [
  { id: 'justo', nome: 'Justinho' },
  { id: 'solto', nome: 'Soltinho' },
  { id: 'evase', nome: 'Rodado / evasê' },
];

export const PELES = ['#fbe3d3', '#f3cdb0', '#e8b896', '#d8a07a', '#d29a73', '#b87a52', '#8d5a3a', '#6b4129', '#4a2c1c'];
export const CABELOS = ['#1e1410', '#3b2415', '#5a3a22', '#8a5a33', '#b98a4e', '#e3c28a', '#f4e2b0', '#a8321f', '#d9568c', '#7b4fd6', '#3d7be0', '#bfbfc7'];
export const OLHOS = ['#2b1b12', '#5a3a22', '#8a6a2b', '#4f7d4a', '#3f7fbf', '#6d7f8f', '#7a4bb0'];
export const LABIOS = ['#c27b72', '#c9566b', '#d9667a', '#e68aa0', '#b83a4b', '#a85a5a', '#f0a3b5'];

export const DEFAULT_PROFILE = {
  nome: '',
  // medidas da Barbara (anotadas por ela, dez/2026); pescoço: 11 cm de largura ≈ 34 cm de contorno
  medidasV: 2,
  altura: 167, busto: 86, cintura: 70, quadril: 90,
  ombros: 39, braco: 28, coxa: 56, entrepernas: 76, pescoco: 34, calcado: 37,
  // aparência (versão 2: baseada nas fotos da Barbara)
  visual: 2,
  pele: '#d8a07a', cabelo: '#1e1410', cabeloComp: 'longo', cabeloEstilo: 'solto', cabeloTextura: 0, franja: false,
  olhos: '#2b1b12', labios: '#c27b72',
  delineado: true, piercing: true, colar: true, sardas: true,
};
export const MEDIDAS_BARBARA = ['medidasV', 'altura', 'busto', 'cintura', 'quadril', 'ombros', 'pescoco'];
export const APARENCIA = ['visual', 'pele', 'cabelo', 'cabeloComp', 'cabeloEstilo', 'cabeloTextura', 'franja', 'olhos', 'labios', 'delineado', 'piercing', 'colar', 'sardas'];

export const MEDIDAS = [
  { k: 'altura', label: 'Altura', min: 140, max: 195, un: 'cm' },
  { k: 'busto', label: 'Busto', min: 70, max: 140, un: 'cm' },
  { k: 'cintura', label: 'Cintura', min: 55, max: 130, un: 'cm' },
  { k: 'quadril', label: 'Quadril', min: 76, max: 150, un: 'cm' },
  { k: 'ombros', label: 'Largura dos ombros', min: 32, max: 50, un: 'cm' },
  { k: 'braco', label: 'Braço (parte de cima)', min: 20, max: 45, un: 'cm' },
  { k: 'coxa', label: 'Coxa', min: 42, max: 80, un: 'cm' },
  { k: 'entrepernas', label: 'Entrepernas', min: 60, max: 100, un: 'cm' },
  { k: 'pescoco', label: 'Pescoço', min: 28, max: 44, un: 'cm' },
  { k: 'calcado', label: 'Calçado', min: 33, max: 45, un: 'nº' },
];

export const COMP_CABELO = [
  { id: 'curto', nome: 'Curtinho' },
  { id: 'chanel', nome: 'Chanel' },
  { id: 'ombro', nome: 'Ombros' },
  { id: 'medio', nome: 'Meio das costas' },
  { id: 'longo', nome: 'Cintura' },
];
export const ESTILO_CABELO = [
  { id: 'solto', nome: 'Solto' },
  { id: 'rabo', nome: 'Rabo de cavalo' },
  { id: 'coque', nome: 'Coque' },
];
export const TEXTURA_CABELO = [
  { id: 0, nome: 'Liso' },
  { id: 1, nome: 'Ondulado' },
  { id: 2, nome: 'Cacheado' },
];

export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const DIAS_LONGO = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

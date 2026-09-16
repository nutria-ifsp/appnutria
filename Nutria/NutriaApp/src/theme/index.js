// src/theme/index.js
// Design tokens extraídos diretamente do protótipo HTML.
// Agora com paletas clara e escura — use o hook useTheme() para ler as cores atuais.
// FONTS, RADIUS e SPACING não mudam entre temas.

export const LIGHT_COLORS = {
  primary:        '#FE4A01',
  primaryDark:    '#E44200',
  secondary:      '#4CAF50',
  textStrong:     '#000000',
  textSubtitle:   '#555555',
  background:     '#FFFFFF',
  surface:        '#FFFFFF',
  lightGray:      '#F0F0F0',
  border:         '#EBEBEB',
  danger:         '#E74C3C',
  premiumPurple:  '#3A1C9C',
};

export const DARK_COLORS = {
  primary:        '#FE5722',
  primaryDark:    '#E44200',
  secondary:      '#4CAF50',
  textStrong:     '#FFFFFF',
  textSubtitle:   '#AAAAAA',
  background:     '#121212',
  surface:        '#1E1E1E',
  lightGray:      '#2A2A2A',
  border:         '#2F2F2F',
  danger:         '#FF6B5B',
  premiumPurple:  '#9D7BFF',
};

// Mantido por retrocompatibilidade — equivale à paleta clara.
// Prefira sempre o hook useTheme() para obter `colors` reativo ao tema atual.
export const COLORS = LIGHT_COLORS;

export const FONTS = {
  regular:  'Poppins_400Regular',
  medium:   'Poppins_500Medium',
  bold:     'Poppins_700Bold',
};

export const RADIUS = {
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  full: 9999,
};

export const SPACING = {
  xs:   8,
  sm:   12,
  md:   16,
  lg:   24,
  xl:   32,
  xxl:  40,
};

// src/components/SadCarrot.js
//
// Cenoura triste desenhada em SVG (react-native-svg, já instalado no app). Usada na tela de
// erro da IA. Por ser vetorial, não precisa de arquivo de imagem e fica nítida em qualquer
// tamanho: use a prop `size` para aumentar ou diminuir.

import React from 'react';
import Svg, { Path, Circle, Line, Ellipse } from 'react-native-svg';

export default function SadCarrot({ size = 120 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityLabel="Cenoura triste">
      {/* folhas */}
      <Path d="M60 40 C52 26 54 14 60 6 C66 14 68 26 60 40 Z" fill="#4CAF50" />
      <Path d="M56 42 C44 34 34 30 26 22 C38 20 50 26 56 42 Z" fill="#2E7D32" />
      <Path d="M64 42 C76 34 86 30 94 22 C82 20 70 26 64 42 Z" fill="#2E7D32" />

      {/* corpo da cenoura */}
      <Path
        d="M60 38 C78 38 88 52 84 70 L66 108 C63 114 57 114 54 108 L36 70 C32 52 42 38 60 38 Z"
        fill="#FE4A01"
      />
      {/* brilho e listras */}
      <Path d="M46 50 C42 56 41 62 42 67" stroke="#FF8A57" strokeWidth="3" strokeLinecap="round" fill="none" />
      <Line x1="68" y1="92" x2="75" y2="92" stroke="#D93F00" strokeWidth="2.5" strokeLinecap="round" />
      <Line x1="60" y1="101" x2="66" y2="101" stroke="#D93F00" strokeWidth="2.5" strokeLinecap="round" />

      {/* sobrancelhas tristes (pontas de dentro mais altas) */}
      <Line x1="42" y1="58" x2="54" y2="53" stroke="#3B1A0A" strokeWidth="3" strokeLinecap="round" />
      <Line x1="78" y1="58" x2="66" y2="53" stroke="#3B1A0A" strokeWidth="3" strokeLinecap="round" />

      {/* olhos */}
      <Circle cx="48" cy="64" r="4.5" fill="#3B1A0A" />
      <Circle cx="72" cy="64" r="4.5" fill="#3B1A0A" />
      <Circle cx="49.5" cy="62.5" r="1.4" fill="#FFFFFF" />
      <Circle cx="73.5" cy="62.5" r="1.4" fill="#FFFFFF" />

      {/* lágrima */}
      <Path d="M47 71 C43.5 76 43.5 80 47 80 C50.5 80 50.5 76 47 71 Z" fill="#60A5FA" />

      {/* boca triste */}
      <Path d="M50 86 Q60 76 70 86" stroke="#3B1A0A" strokeWidth="3" strokeLinecap="round" fill="none" />

      {/* bochechas */}
      <Ellipse cx="40" cy="76" rx="4" ry="2.5" fill="#FF8A57" opacity="0.7" />
      <Ellipse cx="80" cy="76" rx="4" ry="2.5" fill="#FF8A57" opacity="0.7" />
    </Svg>
  );
}

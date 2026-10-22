// src/components/PlateIndicator.js
//
// "Prato" circular dividido em fatias iguais, cada uma na cor do grupo alimentar. É
// qualitativo (sem números nem notas) e o ultraprocessado entra como qualquer outra
// fatia, só que em cinza neutro.
//
// Dois modos:
//   - `groups` sozinho (post): uma fatia para cada grupo marcado.
//   - `groups` + `slots` (meta da semana): as fatias são sempre as de `slots`, na mesma
//     posição; as que estão em `groups` ficam coloridas e as demais ficam vazias.

import React, { useMemo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { getFoodGroup } from '../utils/foodGroups';

const polar = (cx, cy, r, deg) => {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

// Fatia de pizza de `startDeg` a `endDeg` (0° = direita; começamos em -90° = topo)
function slicePath(cx, cy, r, startDeg, endDeg) {
  const start = polar(cx, cy, r, startDeg);
  const end   = polar(cx, cy, r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 1 ${end.x} ${end.y} Z`;
}

// Geometria de uma fatia do modo slots (a mesma do componente), para animar fatias soltas
export function sliceGeometry(size, count, index) {
  const c = size / 2;
  const rim = Math.max(2, size * 0.07);
  const step = 360 / count;
  return {
    d: slicePath(c, c, c - rim, -90 + index * step, -90 + (index + 1) * step),
    gap: Math.max(1, size * 0.03),
  };
}

export default function PlateIndicator({ groups, slots, size = 34 }) {
  const { colors } = useTheme();
  const slices = useMemo(() => {
    if (slots) {
      const on = new Set(groups ?? []);
      // slot = chave de grupo alimentar ou um passo { key, color } de qualquer meta
      return slots.map(s => (typeof s === 'string' ? getFoodGroup(s) : s)).filter(Boolean).map(g => ({ ...g, active: on.has(g.key) }));
    }
    return (groups ?? []).map(getFoodGroup).filter(Boolean).map(g => ({ ...g, active: true }));
  }, [groups, slots]);
  if (slices.length === 0) return null;

  const c = size / 2;
  const rim = Math.max(2, size * 0.07);     // borda do prato
  const r = c - rim;                         // raio da comida
  const step = 360 / slices.length;
  const gap = Math.max(1, size * 0.03);

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} accessibilityLabel="Prato com os grupos alimentares">
      {/* prato: aro por baixo */}
      <Circle cx={c} cy={c} r={c - 0.5} fill={slots ? colors.surface : colors.lightGray} stroke={colors.border} strokeWidth={1} />
      {slices.length === 1 ? (
        <Circle cx={c} cy={c} r={r} fill={slices[0].active ? slices[0].color : 'none'} />
      ) : (
        slices.map((g, i) => (
          <Path
            key={g.key}
            d={slicePath(c, c, r, -90 + i * step, -90 + (i + 1) * step)}
            // fatia vazia: cinza suave; preenchida: a cor do grupo
            fill={g.active ? g.color : colors.textSubtitle + '2E'}
            stroke={colors.surface}
            strokeWidth={gap}
            strokeLinejoin="round"
          />
        ))
      )}
    </Svg>
  );
}

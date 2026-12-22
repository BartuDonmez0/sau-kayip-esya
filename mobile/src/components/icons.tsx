import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

type P = { size?: number; color: string };
const stroke = (color: string) => ({ stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const LensIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={10.5} cy={10.5} r={6.5} {...stroke(color)} />
    <Line x1={15.5} y1={15.5} x2={21} y2={21} {...stroke(color)} />
  </Svg>
);

export const HandIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M3 14h4l4.5 2.2c.8.4 1.8.1 2.2-.7l.1-.2M3 14v6h4l6.5 1.5c.9.2 1.8 0 2.5-.6L21 17" {...stroke(color)} />
    <Rect x={9} y={3} width={8} height={8} rx={1.5} {...stroke(color)} />
  </Svg>
);

export const TagIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M3 12V4.5C3 3.7 3.7 3 4.5 3H12l9 9-9 9-9-9Z" {...stroke(color)} />
    <Circle cx={8} cy={8} r={1.6} {...stroke(color)} />
  </Svg>
);

export const HomeIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M3 11 12 4l9 7" {...stroke(color)} />
    <Path d="M5.5 9.5V20h13V9.5" {...stroke(color)} />
    <Rect x={10} y={14} width={4} height={6} {...stroke(color)} />
  </Svg>
);

export const SealIcon = ({ size = 16, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x={5} y={10} width={14} height={11} rx={2} {...stroke(color)} />
    <Path d="M8 10V7a4 4 0 0 1 8 0v3" {...stroke(color)} />
  </Svg>
);

export const ChatIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M4 5h16v11H10l-5 4v-4H4Z" {...stroke(color)} />
    <Line x1={8} y1={9.5} x2={16} y2={9.5} {...stroke(color)} />
    <Line x1={8} y1={12.5} x2={13} y2={12.5} {...stroke(color)} />
  </Svg>
);

/** Şikayet: bayrak. */
export const FlagIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Line x1={5} y1={3} x2={5} y2={21} {...stroke(color)} />
    <Path d="M5 4h12l-2.5 4L17 12H5" {...stroke(color)} />
  </Svg>
);

/** Yönetici paneli: üç çubuklu grafik. */
export const ChartIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Line x1={4} y1={20} x2={20} y2={20} {...stroke(color)} />
    <Rect x={6} y={11} width={3} height={9} {...stroke(color)} />
    <Rect x={11} y={6} width={3} height={14} {...stroke(color)} />
    <Rect x={16} y={14} width={3} height={6} {...stroke(color)} />
  </Svg>
);

/** Kullanıcılar: iki baş. */
export const UsersIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Rect x={6} y={4} width={7} height={7} rx={3.5} {...stroke(color)} />
    <Path d="M3 20c0-3.5 2.7-6 6.5-6s6.5 2.5 6.5 6" {...stroke(color)} />
    <Path d="M15.5 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c1.9.8 3 2.6 3 5.5" {...stroke(color)} />
  </Svg>
);

/** Ayarlar: kesik dış halka + iç halkalar. */
export const GearIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={8.6} {...stroke(color)} strokeWidth={3} strokeDasharray="3.4 3.4" strokeLinecap="butt" />
    <Circle cx={12} cy={12} r={6.4} {...stroke(color)} strokeWidth={1.6} />
    <Circle cx={12} cy={12} r={2.4} {...stroke(color)} strokeWidth={1.6} />
  </Svg>
);

export const BackIcon = ({ size = 24, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M15 5l-7 7 7 7" {...stroke(color)} />
  </Svg>
);

export const ChevronIcon = ({ size = 16, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M9 5l7 7-7 7" {...stroke(color)} strokeWidth={2} />
  </Svg>
);

/** Giriş ekranındaki bagaj etiketi çizimi. */
export const LuggageTag = ({ width = 150, color }: { width?: number; color: string }) => (
  <Svg width={width} height={width * 1.25} viewBox="0 0 120 150">
    <Path d="M60 2 C 30 10, 95 25, 60 38" stroke={color} strokeWidth={1.5} fill="none" strokeDasharray="3 3" />
    <Path d="M20 50 L60 30 L100 50 L100 140 Q100 146 94 146 L26 146 Q20 146 20 140 Z" fill={color} />
    <Circle cx={60} cy={46} r={6} fill="#F3EFE6" />
    <Line x1={34} y1={80} x2={86} y2={80} stroke="#F3EFE6" strokeWidth={2} />
    <Line x1={34} y1={96} x2={76} y2={96} stroke="#F3EFE6" strokeWidth={2} />
    <Rect x={34} y={110} width={30} height={9} fill="#1A1814" />
    <Rect x={68} y={110} width={18} height={9} fill="#1A1814" />
  </Svg>
);

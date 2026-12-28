import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import type { IconName } from '../types';

export interface AppIconProps {
  name: IconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}

export const AppIcon: React.FC<AppIconProps> = ({
  name,
  size = 16,
  color,
  strokeWidth = 2,
}) => {
  const common = {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'sun' && (
        <>
          <Circle cx={12} cy={12} r={4} {...common} />
          <Path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" {...common} />
        </>
      )}
      {name === 'moon' && (
        <Path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" {...common} />
      )}
      {name === 'arrowLeft' && (
        <Path d="m12 19-7-7 7-7M19 12H5" {...common} />
      )}
      {name === 'arrowRight' && (
        <Path d="M5 12h14m-7-7 7 7-7 7" {...common} />
      )}
      {name === 'chevronRight' && <Path d="m9 18 6-6-6-6" {...common} />}
      {name === 'chevronDown' && <Path d="M6 9l6 6 6-6" {...common} />}
      {name === 'shieldLock' && (
        <>
          <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" {...common} />
          <Rect x={9} y={11} width={6} height={5} rx={1} {...common} />
          <Path d="M10 11V9.5a2 2 0 1 1 4 0V11" {...common} />
        </>
      )}
      {name === 'shieldCheck' && (
        <>
          <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" {...common} />
          <Path d="m9 12 2 2 4-4" {...common} />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x={4} y={11} width={16} height={10} rx={2} {...common} />
          <Path d="M8 11V7a4 4 0 0 1 8 0v4" {...common} />
        </>
      )}
      {name === 'smartphone' && (
        <>
          <Rect x={6} y={2} width={12} height={20} rx={2.5} {...common} />
          <Path d="M12 18h.01" {...common} />
        </>
      )}
      {name === 'barChart' && (
        <Path d="M12 20V10M18 20V4M6 20v-4" {...common} />
      )}
      {name === 'globe' && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Path d="M3 12h18" {...common} />
          <Path d="M12 3a14.5 14.5 0 0 0 0 18 14.5 14.5 0 0 0 0-18" {...common} />
        </>
      )}
      {name === 'cpu' && (
        <>
          <Rect x={6} y={6} width={12} height={12} rx={2} {...common} />
          <Rect x={9.5} y={9.5} width={5} height={5} rx={0.5} {...common} />
          <Path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" {...common} />
        </>
      )}
      {name === 'wifiOff' && (
        <>
          <Path d="m2 2 20 20M8.5 16.5a5 5 0 0 1 7 0M2 8.82a15 15 0 0 1 4.17-2.65M10.66 5c4.01-.36 8.14.9 11.34 3.76M16.85 11.25a10 10 0 0 1 2.22 1.68M5 13a10 10 0 0 1 5.24-2.76" {...common} />
          <Circle cx={12} cy={20} r={1} fill={color} />
        </>
      )}
      {name === 'refresh' && (
        <Path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16M16 16h5v5" {...common} />
      )}
      {name === 'alert' && (
        <>
          <Path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" {...common} />
          <Path d="M12 9v4M12 17h.01" {...common} />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Rect x={3} y={4} width={18} height={18} rx={2} {...common} />
          <Path d="M16 2v4M8 2v4M3 10h18" {...common} />
        </>
      )}
      {name === 'sliders' && (
        <>
          <Line x1={4} y1={21} x2={4} y2={14} {...common} />
          <Line x1={4} y1={10} x2={4} y2={3} {...common} />
          <Line x1={12} y1={21} x2={12} y2={12} {...common} />
          <Line x1={12} y1={8} x2={12} y2={3} {...common} />
          <Line x1={20} y1={21} x2={20} y2={16} {...common} />
          <Line x1={20} y1={12} x2={20} y2={3} {...common} />
          <Line x1={2} y1={14} x2={6} y2={14} {...common} />
          <Line x1={10} y1={8} x2={14} y2={8} {...common} />
          <Line x1={18} y1={16} x2={22} y2={16} {...common} />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Path d="M12 7v5l3 2" {...common} />
        </>
      )}
      {name === 'xCircle' && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Path d="m15 9-6 6M9 9l6 6" {...common} />
        </>
      )}
      {name === 'checkCircle' && (
        <>
          <Circle cx={12} cy={12} r={9} {...common} />
          <Path d="m9 12 2 2 4-4" {...common} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx={11} cy={11} r={7} {...common} />
          <Path d="m20 20-3.5-3.5" {...common} />
        </>
      )}
      {name === 'users' && (
        <>
          <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" {...common} />
          <Circle cx={9} cy={7} r={4} {...common} />
          <Path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" {...common} />
        </>
      )}
      {name === 'grid' && (
        <>
          <Rect x={3} y={3} width={7} height={7} rx={1.5} {...common} />
          <Rect x={14} y={3} width={7} height={7} rx={1.5} {...common} />
          <Rect x={14} y={14} width={7} height={7} rx={1.5} {...common} />
          <Rect x={3} y={14} width={7} height={7} rx={1.5} {...common} />
        </>
      )}
      {name === 'check' && <Path d="M20 6 9 17l-5-5" {...common} />}
    </Svg>
  );
};

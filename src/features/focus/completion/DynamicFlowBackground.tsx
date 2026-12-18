import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

interface DynamicFlowBackgroundProps {
  isDark: boolean;
  haloColor: string;
}

export const DynamicFlowBackground: React.FC<DynamicFlowBackgroundProps> = memo(
  ({ isDark, haloColor }) => {
    const baseBg = isDark ? '#0B1020' : '#F8F9FD';

    return (
      <View style={styles.container} pointerEvents="none">
        {/* Layer 1: Airy Pastel Mesh Backdrop (Static Radial Blobs) */}
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 390 480"
          preserveAspectRatio="xMidYMin slice"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <RadialGradient id="meshMintTL" cx="12%" cy="10%" rx="54%" ry="46%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#0D9488' : '#CCF4EE'}
                stopOpacity={isDark ? '0.28' : '0.72'}
              />
              <Stop
                offset="60%"
                stopColor={isDark ? '#0D9488' : '#CCF4EE'}
                stopOpacity={isDark ? '0.10' : '0.28'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </RadialGradient>

            <RadialGradient id="meshLavTR" cx="88%" cy="12%" rx="52%" ry="44%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#6D28D9' : '#DFD3FA'}
                stopOpacity={isDark ? '0.28' : '0.68'}
              />
              <Stop
                offset="55%"
                stopColor={isDark ? '#8B5CF6' : '#DFD3FA'}
                stopOpacity={isDark ? '0.10' : '0.24'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </RadialGradient>

            <RadialGradient id="meshBlushTR" cx="95%" cy="24%" rx="38%" ry="32%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#BE185D' : '#FADCE6'}
                stopOpacity={isDark ? '0.20' : '0.52'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </RadialGradient>

            <RadialGradient id="meshPeriML" cx="10%" cy="46%" rx="48%" ry="38%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#1D4ED8' : '#D5E2FA'}
                stopOpacity={isDark ? '0.22' : '0.56'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </RadialGradient>

            <RadialGradient id="meshLilacLR" cx="84%" cy="56%" rx="46%" ry="36%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#4338CA' : '#ECE6FC'}
                stopOpacity={isDark ? '0.18' : '0.46'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </RadialGradient>

            {/* Layer 2: Multi-Stop Silky Ribbon Gradients */}
            <SvgLinearGradient id="silkWaveA" x1="0%" y1="15%" x2="100%" y2="85%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#14B8A6' : '#C9F2EB'}
                stopOpacity={isDark ? '0.24' : '0.52'}
              />
              <Stop
                offset="52%"
                stopColor={isDark ? '#6366F1' : '#E0E7FF'}
                stopOpacity={isDark ? '0.18' : '0.42'}
              />
              <Stop
                offset="100%"
                stopColor={isDark ? '#0B1020' : '#FFFFFF'}
                stopOpacity="0"
              />
            </SvgLinearGradient>

            <SvgLinearGradient id="silkWaveB" x1="100%" y1="0%" x2="8%" y2="95%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#7C3AED' : '#E3D5FA'}
                stopOpacity={isDark ? '0.26' : '0.54'}
              />
              <Stop
                offset="48%"
                stopColor={isDark ? '#EC4899' : '#F9D2DF'}
                stopOpacity={isDark ? '0.18' : '0.44'}
              />
              <Stop
                offset="100%"
                stopColor={isDark ? '#0D9488' : '#CCF2EC'}
                stopOpacity={isDark ? '0.12' : '0.32'}
              />
            </SvgLinearGradient>

            <SvgLinearGradient id="silkWaveC" x1="0%" y1="70%" x2="100%" y2="25%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#3B82F6' : '#C8D8FA'}
                stopOpacity={isDark ? '0.22' : '0.50'}
              />
              <Stop
                offset="50%"
                stopColor={isDark ? '#8B5CF6' : '#DDD1FA'}
                stopOpacity={isDark ? '0.22' : '0.48'}
              />
              <Stop
                offset="100%"
                stopColor={isDark ? '#10B981' : '#C6F1E7'}
                stopOpacity={isDark ? '0.18' : '0.42'}
              />
            </SvgLinearGradient>

            <SvgLinearGradient id="silkWaveD" x1="0%" y1="40%" x2="90%" y2="100%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#0EA5E9' : '#D0F4EE'}
                stopOpacity={isDark ? '0.18' : '0.46'}
              />
              <Stop
                offset="65%"
                stopColor={isDark ? '#6366F1' : '#E6ECFA'}
                stopOpacity={isDark ? '0.10' : '0.28'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </SvgLinearGradient>

            <SvgLinearGradient id="silkWaveE" x1="15%" y1="10%" x2="95%" y2="75%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#A78BFA' : '#FFFFFF'}
                stopOpacity={isDark ? '0.12' : '0.36'}
              />
              <Stop
                offset="55%"
                stopColor={isDark ? '#2DD4BF' : '#D4F5EE'}
                stopOpacity={isDark ? '0.14' : '0.32'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </SvgLinearGradient>

            {/* Layer 3: Tapered Pearlescent Highlight Stroke Gradients */}
            <SvgLinearGradient id="trailGrad1" x1="0%" y1="20%" x2="100%" y2="55%">
              <Stop offset="0%" stopColor="#E8FFFC" stopOpacity="0" />
              <Stop
                offset="28%"
                stopColor="#FFFFFF"
                stopOpacity={isDark ? '0.38' : '0.88'}
              />
              <Stop
                offset="66%"
                stopColor="#FFF8FB"
                stopOpacity={isDark ? '0.42' : '0.94'}
              />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </SvgLinearGradient>

            <SvgLinearGradient id="trailGrad2" x1="0%" y1="60%" x2="100%" y2="30%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
              <Stop
                offset="30%"
                stopColor="#E8FFFC"
                stopOpacity={isDark ? '0.36' : '0.86'}
              />
              <Stop
                offset="68%"
                stopColor="#FFFFFF"
                stopOpacity={isDark ? '0.44' : '0.96'}
              />
              <Stop offset="100%" stopColor="#FFF8FB" stopOpacity="0" />
            </SvgLinearGradient>

            <SvgLinearGradient id="trailGrad3" x1="85%" y1="12%" x2="30%" y2="90%">
              <Stop offset="0%" stopColor="#FFF8FB" stopOpacity="0" />
              <Stop
                offset="32%"
                stopColor="#FFFFFF"
                stopOpacity={isDark ? '0.34' : '0.86'}
              />
              <Stop
                offset="70%"
                stopColor="#E8FFFC"
                stopOpacity={isDark ? '0.28' : '0.78'}
              />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </SvgLinearGradient>

            {/* Layer 4: Central Ambient Halo + White Cushion */}
            <RadialGradient id="centerTierHalo" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0%" stopColor={haloColor} stopOpacity="1" />
              <Stop offset="55%" stopColor={haloColor} stopOpacity="0.45" />
              <Stop offset="100%" stopColor={haloColor} stopOpacity="0" />
            </RadialGradient>

            <RadialGradient id="centerCushion" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#1E293B' : '#FFFFFF'}
                stopOpacity={isDark ? '0.48' : '0.88'}
              />
              <Stop
                offset="65%"
                stopColor={isDark ? '#1E293B' : '#FFFFFF'}
                stopOpacity={isDark ? '0.16' : '0.36'}
              />
              <Stop offset="100%" stopColor={baseBg} stopOpacity="0" />
            </RadialGradient>
          </Defs>

          {/* Base Fill */}
          <Rect x="0" y="0" width="390" height="480" fill={baseBg} />

          {/* Layer 1 Blobs */}
          <Rect x="0" y="0" width="390" height="480" fill="url(#meshMintTL)" />
          <Rect x="0" y="0" width="390" height="480" fill="url(#meshLavTR)" />
          <Rect x="0" y="0" width="390" height="480" fill="url(#meshBlushTR)" />
          <Rect x="0" y="0" width="390" height="480" fill="url(#meshPeriML)" />
          <Rect x="0" y="0" width="390" height="480" fill="url(#meshLilacLR)" />

          {/* Layer 2: 5 Overlapping Silky Translucent Cubic-Bezier Ribbons */}
          {/* Wave A: Upper arch cradling above the medallion */}
          <Path
            d="M -30 92 C 52 24, 156 12, 248 56 C 314 88, 368 62, 420 26 L 420 132 C 344 166, 266 132, 184 114 C 106 96, 36 128, -30 166 Z"
            fill="url(#silkWaveA)"
          />

          {/* Wave B: Upper-right diagonal silk fold */}
          <Path
            d="M 420 58 C 350 96, 294 148, 224 196 C 142 252, 62 240, -30 212 L -30 278 C 68 312, 168 308, 260 250 C 330 206, 376 172, 420 156 Z"
            fill="url(#silkWaveB)"
          />

          {/* Wave C: Primary lower-left to mid-right sweeping ribbon */}
          <Path
            d="M -30 194 C 44 250, 118 286, 206 272 C 290 258, 344 198, 420 144 L 420 232 C 344 276, 278 320, 186 326 C 98 332, 34 294, -30 264 Z"
            fill="url(#silkWaveC)"
          />

          {/* Wave D: Lower-left soft aqua fold */}
          <Path
            d="M -30 248 C 52 222, 134 274, 222 296 C 296 314, 356 292, 420 252 L 420 342 C 340 368, 250 366, 152 342 C 74 322, 18 312, -30 330 Z"
            fill="url(#silkWaveD)"
          />

          {/* Wave E: Delicate upper-left translucent veil */}
          <Path
            d="M -20 128 C 66 86, 152 68, 232 104 C 296 132, 348 118, 412 88 L 412 134 C 340 162, 276 160, 212 134 C 138 104, 62 126, -20 168 Z"
            fill="url(#silkWaveE)"
          />

          {/* Subtle static concentric halo ripples around central medallion (195, 175) */}
          <Circle
            cx="195"
            cy="175"
            r="134"
            fill="none"
            stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.52)'}
            strokeWidth="1"
          />
          <Circle
            cx="195"
            cy="175"
            r="164"
            fill="none"
            stroke={isDark ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.34)'}
            strokeWidth="0.9"
          />

          {/* Layer 3: Dual-Stroke Pearlescent Highlight Trails (Soft Halo + Crisp Core) */}
          {/* Trail 1: Upper-left perimeter arc */}
          <Path
            d="M 16 146 C 58 64, 156 34, 246 66 C 294 82, 342 74, 386 44"
            fill="none"
            stroke="url(#trailGrad1)"
            strokeWidth="4.4"
            strokeLinecap="round"
            opacity="0.45"
          />
          <Path
            d="M 16 146 C 58 64, 156 34, 246 66 C 294 82, 342 74, 386 44"
            fill="none"
            stroke="url(#trailGrad1)"
            strokeWidth="1.25"
            strokeLinecap="round"
          />

          {/* Trail 2: Sweeping S-curve dipping below lower-left of badge and rising right */}
          <Path
            d="M -12 206 C 64 252, 134 290, 216 276 C 290 264, 340 202, 404 148"
            fill="none"
            stroke="url(#trailGrad2)"
            strokeWidth="4.6"
            strokeLinecap="round"
            opacity="0.48"
          />
          <Path
            d="M -12 206 C 64 252, 134 290, 216 276 C 290 264, 340 202, 404 148"
            fill="none"
            stroke="url(#trailGrad2)"
            strokeWidth="1.3"
            strokeLinecap="round"
          />

          {/* Trail 3: Delicate secondary right-side crescent fading near y=296 */}
          <Path
            d="M 322 86 C 350 150, 340 228, 286 274 C 258 296, 224 300, 194 298"
            fill="none"
            stroke="url(#trailGrad3)"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.42"
          />
          <Path
            d="M 322 86 C 350 150, 340 228, 286 274 C 258 296, 224 300, 194 298"
            fill="none"
            stroke="url(#trailGrad3)"
            strokeWidth="1.15"
            strokeLinecap="round"
          />

          {/* Trail 4: Subtle lower-left aqua silk sheen */}
          <Path
            d="M -8 274 C 54 246, 118 266, 174 292"
            fill="none"
            stroke="url(#trailGrad2)"
            strokeWidth="3.6"
            strokeLinecap="round"
            opacity="0.35"
          />
          <Path
            d="M -8 274 C 54 246, 118 266, 174 292"
            fill="none"
            stroke="url(#trailGrad2)"
            strokeWidth="1.05"
            strokeLinecap="round"
          />

          {/* Layer 4: Central Tier-Synced Ambient Halo + Soft Cushion */}
          <Circle cx="195" cy="175" r="138" fill="url(#centerTierHalo)" />
          <Circle cx="195" cy="175" r="106" fill="url(#centerCushion)" />
        </Svg>

        {/* Layer 5: Seamless Bottom Fade-Out Mask */}
        <LinearGradient
          colors={
            isDark
              ? ['rgba(11,16,32,0)', 'rgba(11,16,32,0.85)', '#0B1020']
              : ['rgba(248,249,253,0)', 'rgba(248,249,253,0.86)', '#F8F9FD']
          }
          locations={[0.48, 0.76, 1]}
          style={StyleSheet.absoluteFill}
        />
      </View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 460,
    overflow: 'hidden',
  },
});

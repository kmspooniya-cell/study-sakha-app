import React from 'react';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Ellipse,
  Path,
  Circle,
  Rect,
} from 'react-native-svg';
import { BitmojiId } from '../types/groupCreator';

interface BitmojiArtworkProps {
  id: BitmojiId;
  size?: number;
  uidPrefix: string; // Pass unique prefix (e.g. 'grid', 'preview', 'list_1') to prevent gradient ID collisions
}

export const BitmojiArtwork: React.FC<BitmojiArtworkProps> = React.memo(
  function BitmojiArtwork({ id, size = 52, uidPrefix }) {
    const p = `${uidPrefix}_${id}`;

    switch (id) {
      case 'sakha_owl':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <RadialGradient id={`${p}_body`} cx="40%" cy="30%" r="65%">
                <Stop offset="0%" stopColor="#C68B63" />
                <Stop offset="100%" stopColor="#7B4B2A" />
              </RadialGradient>
            </Defs>
            <Ellipse cx="32" cy="56" rx="18" ry="4" fill="#0F172A" fillOpacity={0.16} />
            <Path d="M16 14L23 20L17 25L16 14Z" fill="#7B4B2A" />
            <Path d="M48 14L41 20L47 25L48 14Z" fill="#7B4B2A" />
            <Ellipse cx="32" cy="34" rx="17" ry="18" fill={`url(#${p}_body)`} />
            <Ellipse cx="32" cy="39" rx="11" ry="11" fill="#F8EDE3" />
            <Circle cx="25.5" cy="28" r="6" fill="#FFFFFF" stroke="#475569" strokeWidth={2} />
            <Circle cx="38.5" cy="28" r="6" fill="#FFFFFF" stroke="#475569" strokeWidth={2} />
            <Path d="M31.5 28H32.5" stroke="#475569" strokeWidth={2} />
            <Circle cx="25.5" cy="28" r="2.6" fill="#1E293B" />
            <Circle cx="26.5" cy="27" r="0.9" fill="#FFFFFF" />
            <Circle cx="38.5" cy="28" r="2.6" fill="#1E293B" />
            <Circle cx="39.5" cy="27" r="0.9" fill="#FFFFFF" />
            <Path d="M32 31L29 35H35L32 31Z" fill="#F59E0B" />
            <Path d="M32 37L30 44L32 47L34 44L32 37Z" fill="#2B6E63" />
            <Path
              d="M14 46C20 44 26 45 32 48.5C38 45 44 44 50 46V54C44 52 38 53 32 56.5C26 53 20 52 14 54V46Z"
              fill="#FFFFFF"
              stroke="#334155"
              strokeWidth={2}
              strokeLinejoin="round"
            />
            <Path d="M32 48.5V56.5" stroke="#334155" strokeWidth={2} />
          </Svg>
        );

      case 'ras_topper':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_skin`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#FCD5B5" />
                <Stop offset="100%" stopColor="#E8B088" />
              </LinearGradient>
              <LinearGradient id={`${p}_suit`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#334155" />
                <Stop offset="100%" stopColor="#0F172A" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="57" rx="19" ry="3.5" fill="#0F172A" fillOpacity={0.14} />
            <Path d="M13 55C13 45 20 40 32 40C44 40 51 45 51 55H13Z" fill={`url(#${p}_suit)`} />
            <Path d="M27 40L32 51L37 40H27Z" fill="#FFFFFF" />
            <Path d="M32 42L30.2 49L32 52L33.8 49L32 42Z" fill="#2B6E63" />
            <Circle cx="42" cy="48" r="2.8" fill="#F59E0B" />
            <Rect x="28" y="34" width="8" height="8" rx="3" fill="#E8B088" />
            <Circle cx="32" cy="25" r="12.5" fill={`url(#${p}_skin)`} />
            <Path d="M19 23C19 14 25 10 33 10C41 10 45 15 45 23C42 18 37 16 31 16C25 16 21 19 19 23Z" fill="#1E293B" />
            <Circle cx="27.5" cy="25.5" r="1.7" fill="#1E293B" />
            <Circle cx="36.5" cy="25.5" r="1.7" fill="#1E293B" />
            <Path d="M28.5 31C30 32.8 34 32.8 35.5 31" stroke="#9A3412" strokeWidth={1.8} strokeLinecap="round" />
            <Rect x="22" y="22.5" width="9" height="6" rx="2.5" stroke="#1E293B" strokeWidth={1.4} />
            <Rect x="33" y="22.5" width="9" height="6" rx="2.5" stroke="#1E293B" strokeWidth={1.4} />
            <Path d="M31 25.5H33" stroke="#1E293B" strokeWidth={1.4} />
          </Svg>
        );

      case 'alan_turing':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_coat`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#D6C3A5" />
                <Stop offset="100%" stopColor="#A8906E" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="57" rx="20" ry="3.5" fill="#0F172A" fillOpacity={0.14} />
            <Path d="M14 54C14 44 21 39 32 39C43 39 50 44 50 54H14Z" fill={`url(#${p}_coat)`} />
            <Path d="M28 39L32 47L36 39H28Z" fill="#FFFFFF" />
            <Path d="M32 40L30.8 46L32 48L33.2 46L32 40Z" fill="#334155" />
            <Circle cx="32" cy="24" r="11.5" fill="#FDE0C6" />
            <Path d="M20 22C20 13 26 10 34 11C41 12 44 16 43 22C40 17 34 15 27 16C23 17 21 19 20 22Z" fill="#3F2E21" />
            <Circle cx="28" cy="24.5" r="1.6" fill="#1E293B" />
            <Circle cx="36" cy="24.5" r="1.6" fill="#1E293B" />
            <Path d="M29 29.5C30.8 30.8 33.2 30.8 35 29.5" stroke="#9A3412" strokeWidth={1.6} strokeLinecap="round" />
            <Rect x="17" y="42" width="30" height="14" rx="3" fill="#E2E8F0" stroke="#64748B" strokeWidth={1.5} />
            <Circle cx="23" cy="47" r="2" fill="#475569" />
            <Circle cx="29" cy="47" r="2" fill="#475569" />
            <Circle cx="35" cy="47" r="2" fill="#475569" />
            <Circle cx="41" cy="47" r="2" fill="#475569" />
            <Rect x="21" y="51" width="22" height="2.5" rx="1" fill="#94A3B8" />
          </Svg>
        );

      case 'night_coder':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_hood`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#3B82F6" />
                <Stop offset="100%" stopColor="#1D4ED8" />
              </LinearGradient>
            </Defs>
            <Path d="M49 12C45 14 45 20 49 22C45 23 42 19 43 15C44 12 46.5 11 49 12Z" fill="#FBBF24" />
            <Circle cx="15" cy="17" r="1.8" fill="#FDE68A" />
            <Path d="M13 56C13 44 20 38 32 38C44 38 51 44 51 56H13Z" fill={`url(#${p}_hood)`} />
            <Circle cx="32" cy="26" r="12" fill="#FBD3B3" />
            <Path d="M18 27C18 17 24 12 32 12C40 12 46 17 46 27" stroke="#0F172A" strokeWidth={3.5} strokeLinecap="round" />
            <Rect x="14" y="23" width="5.5" height="10" rx="2.5" fill="#10B981" />
            <Rect x="44.5" y="23" width="5.5" height="10" rx="2.5" fill="#10B981" />
            <Path d="M22 22C24 16 39 15 42 22C38 19 27 19 22 22Z" fill="#1E293B" />
            <Circle cx="28" cy="27" r="1.7" fill="#1E293B" />
            <Circle cx="36" cy="27" r="1.7" fill="#1E293B" />
            <Path d="M29 32.5C31 33.8 33 33.8 35 32.5" stroke="#9A3412" strokeWidth={1.6} strokeLinecap="round" />
            <Path d="M21 47H43L40 55H24L21 47Z" fill="#E2E8F0" stroke="#475569" strokeWidth={1.5} />
            <Circle cx="32" cy="51" r="1.5" fill="#2B6E63" />
          </Svg>
        );

      case 'chai_notes':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_cup`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#EA580C" />
                <Stop offset="100%" stopColor="#9A3412" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="56" rx="18" ry="3.8" fill="#0F172A" fillOpacity={0.16} />
            <Path d="M25 18C23 14 27 11 25 7" stroke="#94A3B8" strokeWidth={2.2} strokeLinecap="round" />
            <Path d="M32 16C30 12 34 9 32 5" stroke="#94A3B8" strokeWidth={2.2} strokeLinecap="round" />
            <Path d="M39 18C37 14 41 11 39 7" stroke="#94A3B8" strokeWidth={2.2} strokeLinecap="round" />
            <Path d="M18 24H46L42 52C41.5 54 38 55 32 55C26 55 22.5 54 22 52L18 24Z" fill={`url(#${p}_cup)`} />
            <Ellipse cx="32" cy="24" rx="14" ry="4" fill="#FDE68A" stroke="#7C2D12" strokeWidth={1.6} />
            <Ellipse cx="32" cy="24" rx="10" ry="2.2" fill="#D97706" />
            <Path d="M21 34C25 36.5 39 36.5 43 34" stroke="#FDBA74" strokeWidth={1.8} strokeDasharray="3 3" />
            <Rect
              x="37"
              y="37"
              width="14"
              height="14"
              rx="2.5"
              rotation={-10}
              origin="37, 37"
              fill="#FEF08A"
              stroke="#CA8A04"
              strokeWidth={1.4}
            />
            <Path d="M40 42L47 41M41 46L48 45" stroke="#854D0E" strokeWidth={1.4} strokeLinecap="round" />
          </Svg>
        );

      case 'hawa_mahal':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_pink`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#FB7185" />
                <Stop offset="100%" stopColor="#BE123C" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="53" rx="24" ry="7" fill="#65A30D" />
            <Ellipse cx="32" cy="51.5" rx="22" ry="5.5" fill="#84CC16" />
            <Rect x="15" y="34" width="34" height="18" rx="2" fill={`url(#${p}_pink)`} />
            <Rect x="20" y="23" width="24" height="12" rx="2" fill="#F43F5E" />
            <Path d="M26 23C26 17 38 17 38 23H26Z" fill="#FDA4AF" stroke="#9F1239" strokeWidth={1.4} />
            <Circle cx="32" cy="14" r="2" fill="#FBBF24" />
            <Path d="M21 38H25V44H21V38ZM30 38H34V44H30V38ZM39 38H43V44H39V38Z" fill="#FFF1F2" />
            <Path d="M24 27H28V32H24V27ZM36 27H40V32H36V27Z" fill="#FFF1F2" />
            <Path d="M29 52V46C29 44.5 35 44.5 35 46V52H29Z" fill="#881337" />
          </Svg>
        );

      case 'library_fort':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_stone`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#FDE68A" />
                <Stop offset="100%" stopColor="#D97706" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="53" rx="24" ry="6.5" fill="#4D7C0F" />
            <Ellipse cx="32" cy="51.5" rx="22" ry="5" fill="#84CC16" />
            <Rect x="13" y="25" width="11" height="26" rx="1.5" fill={`url(#${p}_stone)`} stroke="#B45309" strokeWidth={1.2} />
            <Rect x="40" y="25" width="11" height="26" rx="1.5" fill={`url(#${p}_stone)`} stroke="#B45309" strokeWidth={1.2} />
            <Rect x="22" y="31" width="20" height="20" fill="#FEF3C7" stroke="#B45309" strokeWidth={1.2} />
            <Path d="M23 31C23 23 41 23 41 31H23Z" fill="#EA580C" />
            <Path d="M28 51V42C28 39.5 36 39.5 36 42V51H28Z" fill="#78350F" />
            <Path d="M16 31H20V35H16V31ZM44 31H48V35H44V31Z" fill="#92400E" />
            <Path d="M32 14V23" stroke="#78350F" strokeWidth={1.8} />
            <Path d="M32 14L41 17L32 20V14Z" fill="#2B6E63" />
          </Svg>
        );

      case 'focus_rocket':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_rk`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#F8FAFC" />
                <Stop offset="100%" stopColor="#CBD5E1" />
              </LinearGradient>
            </Defs>
            <Path d="M26 48C26 55 32 59 32 59C32 59 38 55 38 48H26Z" fill="#F97316" />
            <Path d="M29 48C29 52 32 55 32 55C32 55 35 52 35 48H29Z" fill="#FDE047" />
            <Path d="M18 44L25 36V46L18 48V44Z" fill="#2B6E63" />
            <Path d="M46 44L39 36V46L46 48V44Z" fill="#2B6E63" />
            <Path d="M32 8C24 15 22 28 24 46H40C42 28 40 15 32 8Z" fill={`url(#${p}_rk)`} stroke="#475569" strokeWidth={1.6} />
            <Path d="M27.5 14C30 11 34 11 36.5 14L38 19H26L27.5 14Z" fill="#EF4444" />
            <Circle cx="32" cy="29" r="5.5" fill="#38BDF8" stroke="#1E293B" strokeWidth={2} />
            <Circle cx="30.5" cy="27.5" r="1.6" fill="#FFFFFF" />
            <Circle cx="15" cy="18" r="2" fill="#FBBF24" />
            <Circle cx="50" cy="24" r="1.6" fill="#FBBF24" />
          </Svg>
        );

      case 'constitution':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_bk`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#0F766E" />
                <Stop offset="100%" stopColor="#134E4A" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="56" rx="18" ry="3.5" fill="#0F172A" fillOpacity={0.16} />
            <Rect x="16" y="12" width="32" height="41" rx="4" fill={`url(#${p}_bk)`} stroke="#0F172A" strokeWidth={1.5} />
            <Rect x="16" y="12" width="6" height="41" rx="2" fill="#115E59" />
            <Rect x="20" y="48" width="27" height="4" rx="1.5" fill="#F8FAFC" />
            <Circle cx="35" cy="28" r="7.5" stroke="#FBBF24" strokeWidth={2} />
            <Circle cx="35" cy="28" r="2.2" fill="#FBBF24" />
            <Path d="M27 40H43" stroke="#FDE68A" strokeWidth={2} strokeLinecap="round" />
            <Path d="M44 10L53 19L43 29L39 25L44 10Z" fill="#F59E0B" stroke="#78350F" strokeWidth={1.3} />
          </Svg>
        );

      case 'brain_spark':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <RadialGradient id={`${p}_glow`} cx="50%" cy="40%" r="55%">
                <Stop offset="0%" stopColor="#FDE047" />
                <Stop offset="100%" stopColor="#F59E0B" />
              </RadialGradient>
            </Defs>
            <Path d="M32 6V11M13 15L17 19M51 15L47 19M10 31H15M49 31H54" stroke="#F59E0B" strokeWidth={2.5} strokeLinecap="round" />
            <Path
              d="M32 14C22.6 14 17 20.8 17 28.5C17 34.4 20.5 38.4 23.5 41.8C24.4 42.8 25 44 25 45.5H39C39 44 39.6 42.8 40.5 41.8C43.5 38.4 47 34.4 47 28.5C47 20.8 41.4 14 32 14Z"
              fill={`url(#${p}_glow)`}
              stroke="#B45309"
              strokeWidth={1.6}
            />
            <Rect x="25" y="46" width="14" height="4.5" rx="2" fill="#94A3B8" stroke="#475569" strokeWidth={1.3} />
            <Path d="M27.5 51H36.5L35 55H29L27.5 51Z" fill="#64748B" />
            <Path d="M33 22L28 31H33L31 39L37 29H32L33 22Z" fill="#FFFFFF" />
          </Svg>
        );

      case 'science_lab':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_liq`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#34D399" />
                <Stop offset="100%" stopColor="#0D9488" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="56" rx="18" ry="3.5" fill="#0F172A" fillOpacity={0.16} />
            <Circle cx="29" cy="11" r="2.5" fill="#6EE7B7" />
            <Circle cx="36" cy="15" r="2" fill="#34D399" />
            <Rect x="25" y="16" width="14" height="4" rx="2" fill="#CBD5E1" stroke="#475569" strokeWidth={1.5} />
            <Path
              d="M27 20V30L16 49C14.8 51.2 16.4 54 19 54H45C47.6 54 49.2 51.2 48 49L37 30V20H27Z"
              fill="#F8FAFC"
              stroke="#475569"
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
            <Path
              d="M22.5 39H41.5L47 48.8C47.8 50.3 46.7 52.2 45 52.2H19C17.3 52.2 16.2 50.3 17 48.8L22.5 39Z"
              fill={`url(#${p}_liq)`}
            />
            <Circle cx="28" cy="46" r="2.2" fill="#A7F3D0" />
            <Circle cx="36" cy="48" r="1.7" fill="#A7F3D0" />
          </Svg>
        );

      case 'gold_trophy':
        return (
          <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
            <Defs>
              <LinearGradient id={`${p}_gld`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#FDE047" />
                <Stop offset="100%" stopColor="#D97706" />
              </LinearGradient>
            </Defs>
            <Ellipse cx="32" cy="56" rx="16" ry="3.2" fill="#0F172A" fillOpacity={0.16} />
            <Path d="M19 17H12C12 26 16 31 22 31" stroke="#F59E0B" strokeWidth={3.2} strokeLinecap="round" />
            <Path d="M45 17H52C52 26 48 31 42 31" stroke="#F59E0B" strokeWidth={3.2} strokeLinecap="round" />
            <Path d="M19 14H45V26C45 34 39.2 39.5 32 39.5C24.8 39.5 19 34 19 26V14Z" fill={`url(#${p}_gld)`} stroke="#B45309" strokeWidth={1.6} />
            <Rect x="29" y="39" width="6" height="9" fill="#D97706" />
            <Rect x="21" y="48" width="22" height="6" rx="2.5" fill="#78350F" />
            <Path d="M32 20L33.8 23.6L37.8 24.2L34.9 27L35.6 31L32 29.1L28.4 31L29.1 27L26.2 24.2L30.2 23.6L32 20Z" fill="#FFFBEB" />
          </Svg>
        );
    }
  }
);

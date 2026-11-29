import React from 'react';
import { render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { StudyChairCard } from '../components/StudyChairCard';
import { StudyFloorGrid } from '../components/StudyFloorGrid';
import type { ResponsiveMetrics, StudyMember } from '../lib/smartStudyRoomTypes';
import { darkPalette, lightPalette, ThemeProvider } from '../lib/theme';

jest.mock('../components/PulsingEmeraldDot', () => ({ PulsingEmeraldDot: () => null }));
jest.mock('../components/StudyDeskIllustration', () => ({ StudyDeskIllustration: () => null }));

const member: StudyMember = {
  id: 'member-1',
  name: 'Aspirant One',
  initials: 'AO',
  avatarBgColor: '#2B4C7E',
  exam: 'UPSC',
  state: 'available',
  subject: null,
  topic: null,
  mode: null,
  targetSeconds: null,
  elapsedSeconds: 0,
  startedAt: null,
};

const metrics: ResponsiveMetrics = {
  width: 390,
  isMobile: true,
  isTablet: false,
  isDesktop: false,
  gridGap: 8,
  cardPadding: 8,
  cardMinHeight: 140,
  cardRadius: 12,
  containerPaddingX: 16,
  svgWidth: 80,
  svgHeight: 58,
};

function renderChair(mode: 'light' | 'dark') {
  return (
    <ThemeProvider mode={mode}>
      <StudyChairCard
        member={member}
        isCurrentUser={false}
        isDark={mode === 'dark'}
        metrics={metrics}
        cardWidth={160}
        onSelect={() => undefined}
      />
    </ThemeProvider>
  );
}

describe('StudyChairCard theme tokens', () => {
  it('updates card surfaces and text immediately when the active theme changes', () => {
    const view = render(renderChair('light'));
    const card = () => StyleSheet.flatten(view.getByLabelText('Aspirant One, Available').props.style);
    const name = () => StyleSheet.flatten(view.getByText('Aspirant One').props.style);

    expect(card().backgroundColor).toBe(lightPalette.surface);
    expect(card().borderColor).toBe(lightPalette.borderSubtle);
    expect(name().color).toBe(lightPalette.textPrimary);

    view.rerender(renderChair('dark'));

    expect(card().backgroundColor).toBe(darkPalette.surface);
    expect(card().borderColor).toBe(darkPalette.borderSubtle);
    expect(name().color).toBe(darkPalette.textPrimary);
  });

  it('updates the shared Study Floor banner with the active surface and border tokens', () => {
    const view = render(
      <ThemeProvider mode="light">
        <StudyFloorGrid
          chairs={[]}
          currentUserId="member-1"
          isDark={false}
          metrics={metrics}
          onSelectChair={() => undefined}
        />
      </ThemeProvider>,
    );
    const banner = () => StyleSheet.flatten(view.getByTestId('study-floor-banner').props.style);

    expect(banner().backgroundColor).toBe(lightPalette.surface);
    expect(banner().borderColor).toBe(lightPalette.borderSubtle);

    view.rerender(
      <ThemeProvider mode="dark">
        <StudyFloorGrid
          chairs={[]}
          currentUserId="member-1"
          isDark
          metrics={metrics}
          onSelectChair={() => undefined}
        />
      </ThemeProvider>,
    );

    expect(banner().backgroundColor).toBe(darkPalette.surface);
    expect(banner().borderColor).toBe(darkPalette.borderSubtle);
  });
});

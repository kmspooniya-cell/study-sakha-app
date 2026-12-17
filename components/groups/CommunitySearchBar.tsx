import React from 'react';
import {
  Pressable,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';

export type CommunitySearchBarProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onClear?: () => void;
  clearAccessibilityLabel?: string;
  accessibilityLabel?: string;
  testID?: string;
  containerStyle?: StyleProp<ViewStyle>;
};

/** Shared search input matching the Friends tab search field layout and tokens. */
export function CommunitySearchBar({
  value,
  onChangeText,
  placeholder,
  onClear,
  clearAccessibilityLabel = 'Clear search',
  accessibilityLabel,
  testID,
  containerStyle,
}: CommunitySearchBarProps) {
  const { colors, f } = useTheme();
  const inputFontSize = typeof f === 'function' ? f(13) : 13;

  return (
    <View
      style={[
        {
          minHeight: 42,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12,
          gap: 8,
        },
        containerStyle,
      ]}
    >
      <Search size={16} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        returnKeyType="search"
        style={{ flex: 1, color: colors.textPrimary, fontSize: inputFontSize, paddingVertical: 8 }}
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => {
            if (onClear) {
              onClear();
            } else {
              onChangeText('');
            }
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={clearAccessibilityLabel}
        >
          <X size={15} color={colors.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

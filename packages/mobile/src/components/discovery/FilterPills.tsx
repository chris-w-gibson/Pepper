import React from 'react';
import { ScrollView, TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';

export interface FilterOption {
  id: string;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  active: boolean;
  count?: number;
}

interface FilterPillsProps {
  filters: FilterOption[];
  onToggleFilter: (filterId: string) => void;
  onOpenAdvanced?: () => void;
}

export function FilterPills({ filters, onToggleFilter, onOpenAdvanced }: FilterPillsProps) {
  const { theme } = useTheme();

  const handleToggle = (filterId: string) => {
    haptic.light();
    onToggleFilter(filterId);
  };

  const handleOpenAdvanced = () => {
    haptic.medium();
    onOpenAdvanced?.();
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
      style={[styles.scrollView, { backgroundColor: theme.colors.background }]}
    >
      {filters.map((filter) => (
        <TouchableOpacity
          key={filter.id}
          style={[
            styles.pill,
            {
              backgroundColor: filter.active ? theme.colors.primary : theme.colors.surface,
              borderColor: filter.active ? theme.colors.primary : theme.colors.border,
            },
          ]}
          onPress={() => handleToggle(filter.id)}
          activeOpacity={0.7}
        >
          {filter.icon && (
            <Ionicons
              name={filter.icon}
              size={16}
              color={filter.active ? '#FFFFFF' : theme.colors.text}
              style={styles.icon}
            />
          )}
          <Text style={[styles.label, { color: filter.active ? '#FFFFFF' : theme.colors.text }]}>
            {filter.label}
          </Text>
          {filter.count !== undefined && filter.count > 0 && (
            <View
              style={[
                styles.countBadge,
                {
                  backgroundColor: filter.active
                    ? 'rgba(255, 255, 255, 0.2)'
                    : theme.colors.primary + '20',
                },
              ]}
            >
              <Text
                style={[
                  styles.countText,
                  {
                    color: filter.active ? '#FFFFFF' : theme.colors.primary,
                  },
                ]}
              >
                {filter.count}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      ))}

      {onOpenAdvanced && (
        <TouchableOpacity
          style={[
            styles.advancedPill,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
          onPress={handleOpenAdvanced}
          activeOpacity={0.7}
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={theme.colors.primary}
            style={styles.icon}
          />
          <Text style={[styles.label, { color: theme.colors.primary }]}>More Filters</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    maxHeight: 50,
  },
  container: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    flexDirection: 'row',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  advancedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  icon: {
    marginRight: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  countBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
  },
});

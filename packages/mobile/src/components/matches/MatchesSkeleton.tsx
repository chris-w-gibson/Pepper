import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { useTheme } from '@/contexts/ThemeContext';

const { width: screenWidth } = Dimensions.get('window');
const GRID_COLUMNS = 2;
const CARD_SPACING = 16;
const CARD_WIDTH = (screenWidth - CARD_SPACING * 3) / GRID_COLUMNS;
const CARD_HEIGHT = CARD_WIDTH * 1.3;

export function MatchesSkeleton() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <SkeletonLoader width={150} height={28} borderRadius={4} />
        <SkeletonLoader variant="circle" width={32} height={32} />
      </View>

      {/* Grid */}
      <View style={styles.grid}>
        {Array.from({ length: 6 }).map((_, index) => (
          <View key={index} style={[styles.card, { backgroundColor: theme.colors.surface }]}>
            <SkeletonLoader width="100%" height={CARD_HEIGHT * 0.75} borderRadius={12} />
            <View style={styles.cardInfo}>
              <SkeletonLoader width="70%" height={18} borderRadius={4} />
              <SkeletonLoader width="50%" height={14} borderRadius={4} style={{ marginTop: 4 }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: CARD_SPACING / 2,
    paddingTop: CARD_SPACING,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    margin: CARD_SPACING / 2,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardInfo: {
    padding: 12,
    flex: 1,
  },
});

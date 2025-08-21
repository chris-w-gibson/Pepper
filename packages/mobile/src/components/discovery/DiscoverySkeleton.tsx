import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { SkeletonLoader } from '@/components/common/SkeletonLoader';
import { useTheme } from '@/contexts/ThemeContext';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const CARD_WIDTH = screenWidth - 32;
const CARD_HEIGHT = screenHeight * 0.65;

export function DiscoverySkeleton() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Filter Pills Skeleton */}
      <View style={styles.filterContainer}>
        <View style={styles.filterRow}>
          {[1, 2, 3, 4].map((index) => (
            <SkeletonLoader
              key={index}
              width={80}
              height={36}
              borderRadius={18}
              style={styles.filterPill}
            />
          ))}
        </View>
      </View>

      {/* Card Skeleton */}
      <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
        {/* Main Image */}
        <SkeletonLoader width={CARD_WIDTH} height={CARD_HEIGHT * 0.7} borderRadius={16} />

        {/* Card Info */}
        <View style={styles.cardInfo}>
          <View style={styles.headerRow}>
            <SkeletonLoader width="40%" height={28} borderRadius={4} />
            <SkeletonLoader variant="circle" width={20} height={20} />
          </View>

          <View style={styles.badgeRow}>
            <SkeletonLoader width={80} height={24} borderRadius={12} />
            <SkeletonLoader width={60} height={24} borderRadius={12} style={{ marginLeft: 8 }} />
          </View>

          <SkeletonLoader width="100%" height={16} variant="text" lines={2} spacing={4} />

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <SkeletonLoader variant="circle" width={60} height={60} />
            <SkeletonLoader variant="circle" width={80} height={80} />
            <SkeletonLoader variant="circle" width={60} height={60} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
  },
  filterContainer: {
    width: '100%',
    paddingVertical: 8,
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
  },
  filterPill: {
    marginRight: 8,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 16,
    marginTop: 20,
    padding: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  cardInfo: {
    flex: 1,
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginTop: 'auto',
    paddingTop: 16,
  },
});

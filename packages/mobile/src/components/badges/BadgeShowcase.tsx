import React, { useRef, useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  Modal,
  Animated,
  Dimensions,
} from 'react-native';
import { AnimatedBadge } from './AnimatedBadge';
import type { UserBadge, BadgeSeries, BadgeSeriesDefinition } from '../../types/badge-types';

type BadgeShowcaseProps = {
  badges: Array<{
    badge: UserBadge;
    series: BadgeSeries;
    definition: BadgeSeriesDefinition;
  }>;
  onBadgePress?: (badge: UserBadge) => void;
  maxDisplay?: number;
  showProgress?: boolean;
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const BadgeShowcase: React.FC<BadgeShowcaseProps> = ({
  badges,
  onBadgePress,
  maxDisplay = 6,
  showProgress = true,
}) => {
  const [selectedBadge, setSelectedBadge] = useState<(typeof badges)[0] | null>(null);
  const modalAnimation = useRef(new Animated.Value(0)).current;

  const displayBadges = badges.slice(0, maxDisplay);
  const remainingCount = Math.max(0, badges.length - maxDisplay);

  const openBadgeModal = (badge: (typeof badges)[0]) => {
    setSelectedBadge(badge);
    Animated.spring(modalAnimation, {
      toValue: 1,
      useNativeDriver: true,
      tension: 65,
      friction: 10,
    }).start();
  };

  const closeBadgeModal = () => {
    Animated.timing(modalAnimation, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setSelectedBadge(null));
  };

  const modalScale = modalAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0.8, 1],
  });

  const backdropOpacity = modalAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.5],
  });

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.badgeList}
      >
        {displayBadges.map((item) => (
          <TouchableOpacity
            key={item.badge.id}
            onPress={() => {
              openBadgeModal(item);
              onBadgePress?.(item.badge);
            }}
            style={styles.badgeItem}
          >
            <AnimatedBadge
              badge={item.badge}
              series={item.series}
              definition={item.definition}
              size="small"
              showTier={false}
            />
            {showProgress && (
              <ProgressBar
                current={item.badge.progress_value}
                tier={item.badge.tier}
                nextThreshold={getNextThreshold(item.badge.tier)}
              />
            )}
          </TouchableOpacity>
        ))}

        {remainingCount > 0 && (
          <View style={styles.moreBadges}>
            <Text style={styles.moreText}>+{remainingCount}</Text>
          </View>
        )}
      </ScrollView>

      <Modal
        visible={selectedBadge !== null}
        transparent
        animationType="none"
        onRequestClose={closeBadgeModal}
      >
        <View style={styles.modalContainer}>
          <Animated.View
            style={[
              styles.backdrop,
              {
                opacity: backdropOpacity,
              },
            ]}
          >
            <TouchableOpacity
              style={StyleSheet.absoluteFillObject}
              onPress={closeBadgeModal}
              activeOpacity={1}
            />
          </Animated.View>

          {selectedBadge && (
            <Animated.View
              style={[
                styles.modalContent,
                {
                  transform: [{ scale: modalScale }],
                },
              ]}
            >
              <BadgeDetail
                badge={selectedBadge.badge}
                series={selectedBadge.series}
                definition={selectedBadge.definition}
                onClose={closeBadgeModal}
              />
            </Animated.View>
          )}
        </View>
      </Modal>
    </View>
  );
};

type ProgressBarProps = {
  current: number;
  tier: number;
  nextThreshold: number;
};

const ProgressBar: React.FC<ProgressBarProps> = ({ current, tier, nextThreshold }) => {
  const progress = nextThreshold > 0 ? (current / nextThreshold) * 100 : 100;

  return (
    <View style={styles.progressContainer}>
      <View style={styles.progressBar}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.min(100, progress)}%`,
              backgroundColor: getProgressColor(tier),
            },
          ]}
        />
      </View>
    </View>
  );
};

type BadgeDetailProps = {
  badge: UserBadge;
  series: BadgeSeries;
  definition: BadgeSeriesDefinition;
  onClose: () => void;
};

const BadgeDetail: React.FC<BadgeDetailProps> = ({ badge, series, definition, onClose }) => {
  const seasonalTheme = definition.seasonal_theme ? JSON.parse(definition.seasonal_theme) : null;

  return (
    <View style={styles.detailContainer}>
      <TouchableOpacity style={styles.closeButton} onPress={onClose}>
        <Text style={styles.closeText}>✕</Text>
      </TouchableOpacity>

      <AnimatedBadge badge={badge} series={series} definition={definition} size="large" animated />

      <Text style={styles.badgeName}>{series.name}</Text>
      <Text style={styles.badgeDescription}>{series.description}</Text>

      <View style={styles.statsContainer}>
        <StatItem label="Tier" value={`${badge.tier}/3`} />
        <StatItem label="Progress" value={badge.progress_value.toString()} />
        <StatItem
          label="Rarity"
          value={definition.rarity}
          color={getRarityColor(definition.rarity)}
        />
      </View>

      {seasonalTheme && (
        <View style={styles.themeContainer}>
          <Text style={styles.themeTitle}>Seasonal Theme</Text>
          <View style={styles.themeColors}>
            <View style={[styles.colorSwatch, { backgroundColor: seasonalTheme.primaryColor }]} />
            <View style={[styles.colorSwatch, { backgroundColor: seasonalTheme.secondaryColor }]} />
          </View>
        </View>
      )}

      <Text style={styles.obtainedDate}>
        Obtained: {new Date(badge.obtained_at).toLocaleDateString()}
      </Text>
    </View>
  );
};

type StatItemProps = {
  label: string;
  value: string;
  color?: string;
};

const StatItem: React.FC<StatItemProps> = ({ label, value, color }) => (
  <View style={styles.statItem}>
    <Text style={styles.statLabel}>{label}</Text>
    <Text style={[styles.statValue, color && { color }]}>{value}</Text>
  </View>
);

const getNextThreshold = (tier: number): number => {
  const thresholds = [0, 10, 50, 100];
  return thresholds[tier] || 100;
};

const getProgressColor = (tier: number): string => {
  const colors = ['#808080', '#CD7F32', '#C0C0C0', '#FFD700'];
  return colors[tier] || colors[0];
};

const getRarityColor = (rarity: string): string => {
  const colors: Record<string, string> = {
    common: '#808080',
    uncommon: '#1EFF00',
    rare: '#0080FF',
    epic: '#B040FF',
    legendary: '#FF8000',
  };
  return colors[rarity] || colors.common;
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
  },
  badgeList: {
    paddingHorizontal: 16,
    gap: 12,
  },
  badgeItem: {
    alignItems: 'center',
    marginRight: 12,
  },
  moreBadges: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E0E0E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#666',
  },
  progressContainer: {
    marginTop: 6,
    width: 48,
  },
  progressBar: {
    height: 4,
    backgroundColor: '#E0E0E0',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  modalContent: {
    width: SCREEN_WIDTH * 0.9,
    maxWidth: 400,
    backgroundColor: '#FFF',
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  detailContainer: {
    padding: 24,
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F0F0F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 20,
    color: '#666',
  },
  badgeName: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 16,
    color: '#333',
  },
  badgeDescription: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
    marginHorizontal: 16,
  },
  statsContainer: {
    flexDirection: 'row',
    marginTop: 24,
    gap: 32,
  },
  statItem: {
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    color: '#999',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  themeContainer: {
    marginTop: 24,
    alignItems: 'center',
  },
  themeTitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  themeColors: {
    flexDirection: 'row',
    gap: 8,
  },
  colorSwatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  obtainedDate: {
    fontSize: 12,
    color: '#999',
    marginTop: 24,
  },
});

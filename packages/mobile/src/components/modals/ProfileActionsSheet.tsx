import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';

interface ProfileAction {
  id: string;
  label: string;
  icon: string;
  color?: string;
  destructive?: boolean;
}

interface ProfileActionsSheetProps {
  visible: boolean;
  onClose: () => void;
  onAction: (actionId: string) => void;
  userName: string;
  actions?: ProfileAction[];
}

const DEFAULT_ACTIONS: ProfileAction[] = [
  {
    id: 'share',
    label: 'Share Profile',
    icon: 'share-outline',
  },
  {
    id: 'report',
    label: 'Report',
    icon: 'flag-outline',
    color: '#FFA500',
  },
  {
    id: 'block',
    label: 'Block',
    icon: 'hand-left-outline',
    color: '#FF6B6B',
    destructive: true,
  },
];

const { height: screenHeight } = Dimensions.get('window');

export function ProfileActionsSheet({
  visible,
  onClose,
  onAction,
  userName,
  actions = DEFAULT_ACTIONS,
}: ProfileActionsSheetProps) {
  const { theme } = useTheme();

  const handleAction = (actionId: string) => {
    haptic.light();
    onAction(actionId);
    onClose();
  };

  const handleClose = () => {
    haptic.light();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={handleClose}>
        <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
          {/* Handle */}
          <View style={[styles.handle, { backgroundColor: theme.colors.border }]} />

          {/* Title */}
          <Text style={[styles.title, { color: theme.colors.text }]}>{userName}</Text>

          {/* Actions */}
          <View style={styles.actions}>
            {actions.map((action, index) => (
              <TouchableOpacity
                key={action.id}
                style={[styles.actionButton, index === actions.length - 1 && styles.lastAction]}
                onPress={() => handleAction(action.id)}
              >
                <View
                  style={[
                    styles.iconContainer,
                    {
                      backgroundColor: action.destructive
                        ? theme.colors.error + '20'
                        : theme.colors.primary + '20',
                    },
                  ]}
                >
                  <Ionicons
                    name={action.icon as any}
                    size={24}
                    color={
                      action.color ||
                      (action.destructive ? theme.colors.error : theme.colors.primary)
                    }
                  />
                </View>
                <Text
                  style={[
                    styles.actionLabel,
                    {
                      color: action.destructive ? theme.colors.error : theme.colors.text,
                    },
                  ]}
                >
                  {action.label}
                </Text>
                <Ionicons name="chevron-forward" size={20} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            ))}
          </View>

          {/* Cancel Button */}
          <TouchableOpacity
            style={[styles.cancelButton, { backgroundColor: theme.colors.background }]}
            onPress={handleClose}
          >
            <Text style={[styles.cancelText, { color: theme.colors.text }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  container: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 34, // Safe area
    maxHeight: screenHeight * 0.8,
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
  actions: {
    paddingHorizontal: 16,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  lastAction: {
    marginBottom: 8,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  actionLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
  },
  cancelButton: {
    marginHorizontal: 16,
    marginTop: 8,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 16,
    fontWeight: '600',
  },
});

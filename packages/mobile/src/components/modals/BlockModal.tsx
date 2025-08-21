import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';

interface BlockModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  userName: string;
  isLoading?: boolean;
}

export function BlockModal({
  visible,
  onClose,
  onConfirm,
  userName,
  isLoading = false,
}: BlockModalProps) {
  const { theme } = useTheme();

  const handleConfirm = () => {
    haptic.medium();
    onConfirm();
  };

  const handleClose = () => {
    haptic.light();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: theme.colors.surface }]}>
          {/* Icon */}
          <View style={[styles.iconContainer, { backgroundColor: theme.colors.error + '20' }]}>
            <Ionicons name="hand-left" size={48} color={theme.colors.error} />
          </View>

          {/* Title */}
          <Text style={[styles.title, { color: theme.colors.text }]}>Block {userName}?</Text>

          {/* Description */}
          <Text style={[styles.description, { color: theme.colors.textSecondary }]}>
            Blocking will prevent this user from:
          </Text>

          {/* Block Effects List */}
          <View style={styles.effectsList}>
            <View style={styles.effectItem}>
              <Ionicons name="close-circle" size={20} color={theme.colors.error} />
              <Text style={[styles.effectText, { color: theme.colors.text }]}>
                Sending you messages
              </Text>
            </View>
            <View style={styles.effectItem}>
              <Ionicons name="close-circle" size={20} color={theme.colors.error} />
              <Text style={[styles.effectText, { color: theme.colors.text }]}>
                Viewing your profile
              </Text>
            </View>
            <View style={styles.effectItem}>
              <Ionicons name="close-circle" size={20} color={theme.colors.error} />
              <Text style={[styles.effectText, { color: theme.colors.text }]}>
                Appearing in your discovery feed
              </Text>
            </View>
          </View>

          {/* Note */}
          <View style={[styles.noteContainer, { backgroundColor: theme.colors.background }]}>
            <Ionicons name="information-circle" size={20} color={theme.colors.textSecondary} />
            <Text style={[styles.noteText, { color: theme.colors.textSecondary }]}>
              They won't be notified that you blocked them
            </Text>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.button,
                styles.cancelButton,
                { backgroundColor: theme.colors.background },
              ]}
              onPress={handleClose}
              disabled={isLoading}
            >
              <Text style={[styles.cancelText, { color: theme.colors.text }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.confirmButton, { backgroundColor: theme.colors.error }]}
              onPress={handleConfirm}
              disabled={isLoading}
            >
              <Text style={styles.confirmText}>{isLoading ? 'Blocking...' : 'Block User'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  container: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  description: {
    fontSize: 16,
    marginBottom: 20,
    textAlign: 'center',
  },
  effectsList: {
    width: '100%',
    marginBottom: 20,
  },
  effectItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  effectText: {
    fontSize: 14,
    marginLeft: 12,
    flex: 1,
  },
  noteContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    width: '100%',
  },
  noteText: {
    fontSize: 14,
    marginLeft: 8,
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    borderWidth: 1,
  },
  confirmButton: {},
  cancelText: {
    fontSize: 16,
    fontWeight: '600',
  },
  confirmText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

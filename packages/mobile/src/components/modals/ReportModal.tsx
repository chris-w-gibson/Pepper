import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';

export type ReportReason =
  | 'inappropriate_content'
  | 'harassment'
  | 'spam'
  | 'fake_profile'
  | 'underage'
  | 'other';

interface ReportOption {
  id: ReportReason;
  label: string;
  description: string;
  icon: string;
}

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reason: ReportReason, details?: string) => void;
  userName: string;
  isLoading?: boolean;
}

const REPORT_OPTIONS: ReportOption[] = [
  {
    id: 'inappropriate_content',
    label: 'Inappropriate Content',
    description: 'Offensive photos, messages, or profile content',
    icon: 'warning',
  },
  {
    id: 'harassment',
    label: 'Harassment or Bullying',
    description: 'Threatening, abusive, or harassing behavior',
    icon: 'hand-left',
  },
  {
    id: 'spam',
    label: 'Spam or Scam',
    description: 'Suspicious links, fake profiles, or scam attempts',
    icon: 'mail-unread',
  },
  {
    id: 'fake_profile',
    label: 'Fake Profile',
    description: "Using someone else's photos or identity",
    icon: 'person-remove',
  },
  {
    id: 'underage',
    label: 'Underage User',
    description: 'User appears to be under 18 years old',
    icon: 'alert-circle',
  },
  {
    id: 'other',
    label: 'Other',
    description: 'Another reason not listed above',
    icon: 'ellipsis-horizontal',
  },
];

export function ReportModal({
  visible,
  onClose,
  onSubmit,
  userName,
  isLoading = false,
}: ReportModalProps) {
  const { theme } = useTheme();
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [showDetails, setShowDetails] = useState(false);

  const handleSelectReason = (reason: ReportReason) => {
    haptic.light();
    setSelectedReason(reason);
    setShowDetails(true);
  };

  const handleSubmit = () => {
    if (!selectedReason) {
      Alert.alert('Please select a reason', 'You must select a reason for reporting this user.');
      return;
    }

    haptic.medium();
    onSubmit(selectedReason, additionalDetails.trim() || undefined);
  };

  const handleClose = () => {
    haptic.light();
    setSelectedReason(null);
    setAdditionalDetails('');
    setShowDetails(false);
    onClose();
  };

  const renderReasonSelection = () => (
    <ScrollView style={styles.reasonList}>
      {REPORT_OPTIONS.map((option) => (
        <TouchableOpacity
          key={option.id}
          style={[
            styles.reasonOption,
            {
              backgroundColor: theme.colors.surface,
              borderColor:
                selectedReason === option.id ? theme.colors.primary : theme.colors.border,
            },
          ]}
          onPress={() => handleSelectReason(option.id)}
          disabled={isLoading}
        >
          <View style={[styles.reasonIcon, { backgroundColor: theme.colors.primary + '20' }]}>
            <Ionicons name={option.icon as any} size={24} color={theme.colors.primary} />
          </View>
          <View style={styles.reasonContent}>
            <Text style={[styles.reasonLabel, { color: theme.colors.text }]}>{option.label}</Text>
            <Text style={[styles.reasonDescription, { color: theme.colors.textSecondary }]}>
              {option.description}
            </Text>
          </View>
          {selectedReason === option.id && (
            <Ionicons name="checkmark-circle" size={24} color={theme.colors.primary} />
          )}
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderDetailsInput = () => (
    <View style={styles.detailsSection}>
      <Text style={[styles.detailsLabel, { color: theme.colors.text }]}>
        Additional Details (Optional)
      </Text>
      <Text style={[styles.detailsHint, { color: theme.colors.textSecondary }]}>
        Please provide any additional information that might help us review this report
      </Text>
      <TextInput
        style={[
          styles.detailsInput,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            color: theme.colors.text,
          },
        ]}
        placeholder="Type your message here..."
        placeholderTextColor={theme.colors.textSecondary}
        multiline
        numberOfLines={4}
        maxLength={500}
        value={additionalDetails}
        onChangeText={setAdditionalDetails}
        editable={!isLoading}
      />
      <Text style={[styles.charCount, { color: theme.colors.textSecondary }]}>
        {additionalDetails.length}/500
      </Text>
    </View>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
            <Ionicons name="close" size={30} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Report {userName}</Text>
          <View style={styles.headerRight} />
        </View>

        {/* Content */}
        {!showDetails ? (
          <>
            <View style={styles.introSection}>
              <Text style={[styles.introText, { color: theme.colors.text }]}>
                Why are you reporting this user?
              </Text>
              <Text style={[styles.introSubtext, { color: theme.colors.textSecondary }]}>
                Your report is anonymous and helps keep our community safe
              </Text>
            </View>
            {renderReasonSelection()}
          </>
        ) : (
          <>
            <TouchableOpacity style={styles.backButton} onPress={() => setShowDetails(false)}>
              <Ionicons name="arrow-back" size={24} color={theme.colors.primary} />
              <Text style={[styles.backText, { color: theme.colors.primary }]}>Change reason</Text>
            </TouchableOpacity>
            {renderDetailsInput()}
          </>
        )}

        {/* Action Buttons */}
        <View style={[styles.actionBar, { backgroundColor: theme.colors.background }]}>
          <TouchableOpacity
            style={[styles.button, styles.cancelButton, { backgroundColor: theme.colors.surface }]}
            onPress={handleClose}
            disabled={isLoading}
          >
            <Text style={[styles.cancelButtonText, { color: theme.colors.text }]}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.button,
              styles.submitButton,
              {
                backgroundColor: selectedReason ? theme.colors.error : theme.colors.border,
              },
            ]}
            onPress={handleSubmit}
            disabled={!selectedReason || isLoading}
          >
            <Text style={styles.submitButtonText}>
              {isLoading ? 'Submitting...' : 'Submit Report'}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 60,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  headerRight: {
    width: 44,
  },
  introSection: {
    padding: 24,
    alignItems: 'center',
  },
  introText: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  introSubtext: {
    fontSize: 14,
    textAlign: 'center',
  },
  reasonList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  reasonOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    marginBottom: 12,
  },
  reasonIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  reasonContent: {
    flex: 1,
  },
  reasonLabel: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  reasonDescription: {
    fontSize: 14,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  backText: {
    fontSize: 16,
    marginLeft: 8,
  },
  detailsSection: {
    flex: 1,
    padding: 16,
  },
  detailsLabel: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  detailsHint: {
    fontSize: 14,
    marginBottom: 16,
  },
  detailsInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    minHeight: 120,
    textAlignVertical: 'top',
    fontSize: 16,
  },
  charCount: {
    fontSize: 12,
    textAlign: 'right',
    marginTop: 8,
  },
  actionBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingBottom: 40,
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    borderWidth: 1,
  },
  submitButton: {},
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

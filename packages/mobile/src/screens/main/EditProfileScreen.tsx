import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { apiClient } from '@/services/api';
import { photoService } from '@/services/photo';
import { DATING_TYPE_COLORS, DATING_TYPE_LABELS, MAX_BIO_LENGTH, MAX_INTERESTS } from '@/constants';
import type { DatingType } from '@/types';

interface Interest {
  id: string;
  name: string;
}

const SUGGESTED_INTERESTS: Interest[] = [
  { id: '1', name: 'Travel' },
  { id: '2', name: 'Music' },
  { id: '3', name: 'Cooking' },
  { id: '4', name: 'Fitness' },
  { id: '5', name: 'Movies' },
  { id: '6', name: 'Reading' },
  { id: '7', name: 'Gaming' },
  { id: '8', name: 'Photography' },
  { id: '9', name: 'Art' },
  { id: '10', name: 'Outdoors' },
  { id: '11', name: 'Dancing' },
  { id: '12', name: 'Sports' },
  { id: '13', name: 'Coffee' },
  { id: '14', name: 'Wine' },
  { id: '15', name: 'Pets' },
];

export function EditProfileScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const navigation = useNavigation();
  const queryClient = useQueryClient();

  // Form state
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [datingType, setDatingType] = useState<DatingType | undefined>();
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch current profile
  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const response = await apiClient.getProfile();
      return response.data;
    },
  });

  // Initialize form with current data
  useEffect(() => {
    if (profile) {
      setUsername(profile.username || '');
      setBio(profile.profile?.bio || '');
      setSelectedInterests(profile.profile?.interests || []);
      setDatingType(profile.datingType);
      setSelectedPhotos(profile.profile?.photoUrls || []);
    }
  }, [profile]);

  // Update profile mutation
  const updateProfileMutation = useMutation({
    mutationFn: async (data: any) => {
      return apiClient.updateProfile(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      Alert.alert('Success', 'Profile updated successfully!');
      navigation.goBack();
    },
    onError: () => {
      Alert.alert('Error', 'Failed to update profile. Please try again.');
    },
  });

  const handlePickImage = async () => {
    try {
      const asset = await photoService.pickFromLibrary();

      if (asset) {
        setUploadingPhoto(true);

        try {
          // Compress the image before uploading
          const compressedUri = await photoService.compressImage(asset.uri);

          // Upload the photo
          const uploadResult = await photoService.uploadPhoto(compressedUri);

          // Add the uploaded photo URL to the list
          setSelectedPhotos([...selectedPhotos, uploadResult.url]);
        } catch (uploadError) {
          Alert.alert('Upload Failed', 'Failed to upload photo. Please try again.');
          console.error('Photo upload error:', uploadError);
        } finally {
          setUploadingPhoto(false);
        }
      }
    } catch (error: any) {
      if (error.message.includes('permission')) {
        Alert.alert(
          'Permission Denied',
          'You need to grant photo library permissions to upload photos.',
        );
      } else {
        Alert.alert('Error', 'Failed to pick photo. Please try again.');
      }
    }
  };

  const handleTakePhoto = async () => {
    try {
      const asset = await photoService.takePhoto();

      if (asset) {
        setUploadingPhoto(true);

        try {
          // Compress the image before uploading
          const compressedUri = await photoService.compressImage(asset.uri);

          // Upload the photo
          const uploadResult = await photoService.uploadPhoto(compressedUri);

          // Add the uploaded photo URL to the list
          setSelectedPhotos([...selectedPhotos, uploadResult.url]);
        } catch (uploadError) {
          Alert.alert('Upload Failed', 'Failed to upload photo. Please try again.');
          console.error('Photo upload error:', uploadError);
        } finally {
          setUploadingPhoto(false);
        }
      }
    } catch (error: any) {
      if (error.message.includes('permission')) {
        Alert.alert('Permission Denied', 'You need to grant camera permissions to take photos.');
      } else {
        Alert.alert('Error', 'Failed to take photo. Please try again.');
      }
    }
  };

  const handleRemovePhoto = (index: number) => {
    const newPhotos = [...selectedPhotos];
    newPhotos.splice(index, 1);
    setSelectedPhotos(newPhotos);
  };

  const toggleInterest = (interest: string) => {
    if (selectedInterests.includes(interest)) {
      setSelectedInterests(selectedInterests.filter((i) => i !== interest));
    } else if (selectedInterests.length < MAX_INTERESTS) {
      setSelectedInterests([...selectedInterests, interest]);
    } else {
      Alert.alert('Limit Reached', `You can only select up to ${MAX_INTERESTS} interests.`);
    }
  };

  const handleSave = async () => {
    if (!username.trim()) {
      Alert.alert('Error', 'Username is required');
      return;
    }

    setIsSubmitting(true);

    try {
      await updateProfileMutation.mutateAsync({
        username: username.trim(),
        datingType,
        profile: {
          bio: bio.trim(),
          interests: selectedInterests,
          photoUrls: selectedPhotos,
        },
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Photos Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Photos</Text>
          <Text style={[styles.sectionSubtitle, { color: theme.colors.textSecondary }]}>
            Add up to 6 photos to your profile
          </Text>

          <View style={styles.photosGrid}>
            {[...Array(6)].map((_, index) => {
              const photo = selectedPhotos[index];

              return (
                <TouchableOpacity
                  key={index}
                  style={[styles.photoSlot, { backgroundColor: theme.colors.surface }]}
                  onPress={() => {
                    if (photo) {
                      handleRemovePhoto(index);
                    } else if (!uploadingPhoto) {
                      Alert.alert('Add Photo', 'Choose a photo source', [
                        { text: 'Camera', onPress: handleTakePhoto },
                        { text: 'Photo Library', onPress: handlePickImage },
                        { text: 'Cancel', style: 'cancel' },
                      ]);
                    }
                  }}
                  disabled={uploadingPhoto && !photo}
                >
                  {photo ? (
                    <>
                      <Image source={{ uri: photo }} style={styles.photo} />
                      <TouchableOpacity
                        style={styles.removePhotoButton}
                        onPress={() => handleRemovePhoto(index)}
                      >
                        <Ionicons name="close-circle" size={24} color="#FF6B6B" />
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      {uploadingPhoto && index === selectedPhotos.length ? (
                        <ActivityIndicator size="small" color={theme.colors.primary} />
                      ) : (
                        <>
                          <Ionicons name="camera" size={32} color={theme.colors.textSecondary} />
                          <Text
                            style={[styles.addPhotoText, { color: theme.colors.textSecondary }]}
                          >
                            Add Photo
                          </Text>
                        </>
                      )}
                    </>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Basic Info Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Basic Info</Text>

          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: theme.colors.text }]}>Username</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                },
              ]}
              value={username}
              onChangeText={setUsername}
              placeholder="Enter your username"
              placeholderTextColor={theme.colors.textSecondary}
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.inputLabel, { color: theme.colors.text }]}>Dating Type</Text>
            <View style={styles.datingTypeOptions}>
              {Object.entries(DATING_TYPE_LABELS).map(([type, label]) => (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.datingTypeOption,
                    {
                      backgroundColor:
                        datingType === type
                          ? DATING_TYPE_COLORS[type as DatingType]
                          : theme.colors.surface,
                      borderColor:
                        datingType === type
                          ? DATING_TYPE_COLORS[type as DatingType]
                          : theme.colors.border,
                    },
                  ]}
                  onPress={() => setDatingType(type as DatingType)}
                >
                  <Text
                    style={[
                      styles.datingTypeText,
                      { color: datingType === type ? '#FFFFFF' : theme.colors.text },
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* Bio Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>About Me</Text>

          <View style={styles.inputGroup}>
            <View style={styles.inputHeader}>
              <Text style={[styles.inputLabel, { color: theme.colors.text }]}>Bio</Text>
              <Text style={[styles.charCount, { color: theme.colors.textSecondary }]}>
                {bio.length}/{MAX_BIO_LENGTH}
              </Text>
            </View>
            <TextInput
              style={[
                styles.textArea,
                {
                  backgroundColor: theme.colors.surface,
                  color: theme.colors.text,
                },
              ]}
              value={bio}
              onChangeText={setBio}
              placeholder="Tell others about yourself..."
              placeholderTextColor={theme.colors.textSecondary}
              multiline
              maxLength={MAX_BIO_LENGTH}
              textAlignVertical="top"
            />
          </View>
        </View>

        {/* Interests Section */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Interests</Text>
          <Text style={[styles.sectionSubtitle, { color: theme.colors.textSecondary }]}>
            Select up to {MAX_INTERESTS} interests ({selectedInterests.length}/{MAX_INTERESTS})
          </Text>

          <View style={styles.interestsGrid}>
            {SUGGESTED_INTERESTS.map((interest) => {
              const isSelected = selectedInterests.includes(interest.name);

              return (
                <TouchableOpacity
                  key={interest.id}
                  style={[
                    styles.interestChip,
                    {
                      backgroundColor: isSelected ? theme.colors.primary : theme.colors.surface,
                      borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                    },
                  ]}
                  onPress={() => toggleInterest(interest.name)}
                >
                  <Text
                    style={[
                      styles.interestText,
                      { color: isSelected ? '#FFFFFF' : theme.colors.text },
                    ]}
                  >
                    {interest.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Save Button */}
        <TouchableOpacity
          style={[styles.saveButton, { backgroundColor: theme.colors.primary }]}
          onPress={handleSave}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>Save Changes</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    marginBottom: 16,
  },
  photosGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  photoSlot: {
    width: '31.33%',
    aspectRatio: 1,
    margin: '1.33%',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  removePhotoButton: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  addPhotoText: {
    fontSize: 12,
    marginTop: 4,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 8,
  },
  charCount: {
    fontSize: 14,
  },
  input: {
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
  },
  textArea: {
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    minHeight: 120,
  },
  datingTypeOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  datingTypeOption: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
    margin: 6,
    borderWidth: 2,
  },
  datingTypeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  interestsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  interestChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    margin: 6,
    borderWidth: 1,
  },
  interestText: {
    fontSize: 14,
  },
  saveButton: {
    padding: 16,
    borderRadius: 24,
    alignItems: 'center',
    marginTop: 16,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

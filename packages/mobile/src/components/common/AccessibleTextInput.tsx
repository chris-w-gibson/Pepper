import React, { forwardRef } from 'react';
import { TextInput, TextInputProps, View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';
import { a11y } from '@/utils/accessibility';

interface AccessibleTextInputProps extends TextInputProps {
  label: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  containerStyle?: any;
}

export const AccessibleTextInput = forwardRef<TextInput, AccessibleTextInputProps>(
  ({ label, error, helperText, required, containerStyle, style, ...props }, ref) => {
    const { theme } = useTheme();
    const inputId = `input-${label.toLowerCase().replace(/\s+/g, '-')}`;

    const accessibilityLabel = `${label}${required ? ', required' : ''}${error ? `, error: ${error}` : ''}`;

    return (
      <View style={[styles.container, containerStyle]}>
        <Text
          style={[styles.label, { color: theme.colors.text }]}
          nativeID={`${inputId}-label`}
          {...a11y.headingProps(3)}
        >
          {label}
          {required && <Text style={[styles.required, { color: theme.colors.error }]}> *</Text>}
        </Text>

        <TextInput
          ref={ref}
          style={[
            styles.input,
            {
              backgroundColor: theme.colors.surface,
              borderColor: error ? theme.colors.error : theme.colors.border,
              color: theme.colors.text,
            },
            style,
          ]}
          placeholderTextColor={theme.colors.textSecondary}
          accessible={true}
          accessibilityLabel={accessibilityLabel}
          accessibilityLabelledBy={`${inputId}-label`}
          accessibilityDescribedBy={
            error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined
          }
          accessibilityState={{
            disabled: props.editable === false,
            selected: false,
          }}
          accessibilityValue={{ text: props.value }}
          {...props}
        />

        {error && (
          <Text
            style={[styles.errorText, { color: theme.colors.error }]}
            nativeID={`${inputId}-error`}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {error}
          </Text>
        )}

        {helperText && !error && (
          <Text
            style={[styles.helperText, { color: theme.colors.textSecondary }]}
            nativeID={`${inputId}-helper`}
          >
            {helperText}
          </Text>
        )}
      </View>
    );
  },
);

AccessibleTextInput.displayName = 'AccessibleTextInput';

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  required: {
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    minHeight: 56,
  },
  errorText: {
    fontSize: 14,
    marginTop: 4,
    marginLeft: 4,
  },
  helperText: {
    fontSize: 14,
    marginTop: 4,
    marginLeft: 4,
  },
});

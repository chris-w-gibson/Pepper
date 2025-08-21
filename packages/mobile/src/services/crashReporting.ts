import * as Sentry from 'sentry-expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

interface CrashReportingConfig {
  dsn: string;
  environment: 'development' | 'staging' | 'production';
  enableInDevelopment?: boolean;
}

class CrashReportingService {
  private isInitialized = false;

  initialize(config: CrashReportingConfig): void {
    if (this.isInitialized) return;

    const isDevelopment = __DEV__;

    if (isDevelopment && !config.enableInDevelopment) {
      console.log('Crash reporting disabled in development');
      return;
    }

    try {
      Sentry.init({
        dsn: config.dsn,
        enableInExpoDevelopment: config.enableInDevelopment || false,
        environment: config.environment,
        debug: isDevelopment,
        integrations: [
          new Sentry.Native.ReactNativeTracing({
            tracingOrigins: ['localhost', /^https:\/\/api\.pepper\.app\/api/],
            routingInstrumentation: new Sentry.Native.ReactNavigationInstrumentation(),
          }),
        ],
        tracesSampleRate: isDevelopment ? 1.0 : 0.2,
        beforeSend: (event, _hint) => {
          // Filter out sensitive data
          if (event.request?.cookies) {
            delete event.request.cookies;
          }
          if (event.request?.headers) {
            delete event.request.headers.authorization;
          }

          // Don't send events in development unless explicitly enabled
          if (isDevelopment && !config.enableInDevelopment) {
            return null;
          }

          return event;
        },
      });

      // Set initial context
      this.setContext();

      this.isInitialized = true;
      console.log('Crash reporting initialized');
    } catch (error) {
      console.error('Failed to initialize crash reporting:', error);
    }
  }

  private setContext(): void {
    Sentry.Native.setTags({
      platform: Platform.OS,
      platformVersion: Platform.Version.toString(),
      appVersion: Constants.expoConfig?.version || 'unknown',
      buildNumber: this.getBuildNumber(),
      expoSdkVersion: Constants.expoConfig?.sdkVersion || 'unknown',
    });

    Sentry.Native.setContext('device', {
      deviceName: Constants.deviceName,
      isDevice: Constants.isDevice,
      platformVersion: Platform.Version,
    });

    Sentry.Native.setContext('app', {
      version: Constants.expoConfig?.version,
      build: this.getBuildNumber(),
      slug: Constants.expoConfig?.slug,
    });
  }

  private getBuildNumber(): string {
    if (Platform.OS === 'ios') {
      return Constants.expoConfig?.ios?.buildNumber || 'unknown';
    }
    return Constants.expoConfig?.android?.versionCode?.toString() || 'unknown';
  }

  setUser(user: { id: string; username?: string; email?: string } | null): void {
    if (!this.isInitialized) return;

    if (user) {
      Sentry.Native.setUser({
        id: user.id,
        username: user.username,
        email: user.email,
      });
    } else {
      Sentry.Native.setUser(null);
    }
  }

  addBreadcrumb(
    message: string,
    category: string,
    level: Sentry.Severity = Sentry.Severity.Info,
    data?: Record<string, any>,
  ): void {
    if (!this.isInitialized) return;

    Sentry.Native.addBreadcrumb({
      message,
      category,
      level,
      data,
      timestamp: Date.now() / 1000,
    });
  }

  captureException(error: Error, context?: Record<string, any>): void {
    if (!this.isInitialized) {
      console.error('Unhandled error (Sentry not initialized):', error);
      return;
    }

    if (context) {
      Sentry.Native.withScope((scope) => {
        Object.entries(context).forEach(([key, value]) => {
          scope.setContext(key, value);
        });
        Sentry.Native.captureException(error);
      });
    } else {
      Sentry.Native.captureException(error);
    }
  }

  captureMessage(
    message: string,
    level: Sentry.Severity = Sentry.Severity.Info,
    context?: Record<string, any>,
  ): void {
    if (!this.isInitialized) return;

    if (context) {
      Sentry.Native.withScope((scope) => {
        Object.entries(context).forEach(([key, value]) => {
          scope.setContext(key, value);
        });
        Sentry.Native.captureMessage(message, level);
      });
    } else {
      Sentry.Native.captureMessage(message, level);
    }
  }

  startTransaction(name: string, op: string): Sentry.Native.Transaction | null {
    if (!this.isInitialized) return null;

    return Sentry.Native.startTransaction({
      name,
      op,
    });
  }

  // Specific error handlers
  handleApiError(error: any, endpoint: string, method: string): void {
    this.captureException(error, {
      api: {
        endpoint,
        method,
        statusCode: error.response?.status,
        responseData: error.response?.data,
      },
    });
  }

  handleNavigationError(error: any, routeName: string): void {
    this.captureException(error, {
      navigation: {
        routeName,
        error: error.message,
      },
    });
  }

  handleFormError(error: any, formName: string, formData?: Record<string, any>): void {
    // Don't log sensitive form data
    const sanitizedData = formData
      ? Object.keys(formData).reduce(
          (acc, key) => {
            if (['password', 'otp', 'creditCard'].includes(key)) {
              acc[key] = '[REDACTED]';
            } else {
              acc[key] = formData[key];
            }
            return acc;
          },
          {} as Record<string, any>,
        )
      : undefined;

    this.captureException(error, {
      form: {
        name: formName,
        data: sanitizedData,
      },
    });
  }
}

export const crashReporting = new CrashReportingService();

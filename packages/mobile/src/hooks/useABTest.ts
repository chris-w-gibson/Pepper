import { useEffect, useState } from 'react';
import { abTesting, Variant } from '@/services/abTesting';
import { useAuth } from '@/contexts/AuthContext';

export function useABTest(experimentId: string) {
  const { user } = useAuth();
  const [variant, setVariant] = useState<Variant | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadVariant() {
      if (!user) {
        setVariant(null);
        setIsLoading(false);
        return;
      }

      try {
        // Initialize AB testing if needed
        await abTesting.initialize(user.id, {
          isPepperPlus: user.isPepperPlus,
          age: calculateAge(user.birthDate),
          datingType: user.datingType,
          location: user.profile?.location,
        });

        // Get variant
        const assignedVariant = abTesting.getVariant(experimentId);
        setVariant(assignedVariant);
      } catch (error) {
        console.error('Failed to load AB test variant:', error);
        setVariant(null);
      } finally {
        setIsLoading(false);
      }
    }

    loadVariant();
  }, [experimentId, user]);

  const trackConversion = (conversionType: string, value?: number) => {
    if (variant) {
      abTesting.trackConversion(experimentId, conversionType, value);
    }
  };

  return {
    variant,
    isLoading,
    variantId: variant?.id,
    config: variant?.config,
    trackConversion,
  };
}

// Specific hooks for common experiments
export function useFeatureFlag(featureName: string): boolean {
  const { config, isLoading } = useABTest(featureName);
  return !isLoading && config?.enabled === true;
}

export function useDiscoveryAlgorithm() {
  const { config, trackConversion } = useABTest('discovery_algorithm');

  return {
    algorithm: config?.algorithm || 'standard',
    boostFactor: config?.boostFactor || 1.0,
    trackMatch: () => trackConversion('match'),
    trackMessage: () => trackConversion('message_sent'),
  };
}

export function useOnboardingFlow() {
  const { config, trackConversion } = useABTest('onboarding_flow');

  return {
    steps: config?.steps || ['welcome', 'profile', 'interests', 'photos'],
    trackStepCompleted: (step: string) => trackConversion('step_completed', step),
    trackOnboardingCompleted: () => trackConversion('onboarding_completed'),
  };
}

function calculateAge(birthDate?: string): number | undefined {
  if (!birthDate) return undefined;

  const today = new Date();
  const birth = new Date(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }

  return age;
}

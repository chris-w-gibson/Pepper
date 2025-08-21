import AsyncStorage from '@react-native-async-storage/async-storage';
import { analytics } from './analytics';

export interface Experiment {
  id: string;
  name: string;
  description: string;
  variants: Variant[];
  allocation: number; // Percentage of users to include (0-100)
  startDate?: string;
  endDate?: string;
  targetAudience?: TargetAudience;
}

export interface Variant {
  id: string;
  name: string;
  weight: number; // Relative weight for distribution
  config: Record<string, any>;
}

export interface TargetAudience {
  isPepperPlus?: boolean;
  minAge?: number;
  maxAge?: number;
  datingTypes?: string[];
  locations?: string[];
}

interface ExperimentAssignment {
  experimentId: string;
  variantId: string;
  assignedAt: string;
}

class ABTestingService {
  private experiments: Map<string, Experiment> = new Map();
  private assignments: Map<string, ExperimentAssignment> = new Map();
  private userId: string | null = null;
  private userProperties: Record<string, any> = {};
  private storageKey = '@pepper/ab_assignments';

  async initialize(userId: string, userProperties: Record<string, any>): Promise<void> {
    this.userId = userId;
    this.userProperties = userProperties;

    // Load saved assignments
    await this.loadAssignments();

    // In production, fetch experiments from server
    await this.fetchExperiments();
  }

  private async loadAssignments(): Promise<void> {
    try {
      const saved = await AsyncStorage.getItem(this.storageKey);
      if (saved) {
        const assignments = JSON.parse(saved);
        this.assignments = new Map(Object.entries(assignments));
      }
    } catch (error) {
      console.error('Failed to load AB test assignments:', error);
    }
  }

  private async saveAssignments(): Promise<void> {
    try {
      const assignments = Object.fromEntries(this.assignments);
      await AsyncStorage.setItem(this.storageKey, JSON.stringify(assignments));
    } catch (error) {
      console.error('Failed to save AB test assignments:', error);
    }
  }

  private async fetchExperiments(): Promise<void> {
    // In production, fetch from server
    // For now, define experiments locally
    this.experiments.set('onboarding_flow', {
      id: 'onboarding_flow',
      name: 'Onboarding Flow Test',
      description: 'Test different onboarding flows',
      allocation: 100,
      variants: [
        {
          id: 'control',
          name: 'Control',
          weight: 50,
          config: { steps: ['welcome', 'profile', 'interests', 'photos'] },
        },
        {
          id: 'quick_start',
          name: 'Quick Start',
          weight: 50,
          config: { steps: ['welcome', 'quick_profile'] },
        },
      ],
    });

    this.experiments.set('discovery_algorithm', {
      id: 'discovery_algorithm',
      name: 'Discovery Algorithm Test',
      description: 'Test different matching algorithms',
      allocation: 50,
      targetAudience: { isPepperPlus: true },
      variants: [
        {
          id: 'standard',
          name: 'Standard Algorithm',
          weight: 50,
          config: { algorithm: 'standard', boostFactor: 1.0 },
        },
        {
          id: 'ai_enhanced',
          name: 'AI Enhanced',
          weight: 50,
          config: { algorithm: 'ai_enhanced', boostFactor: 1.5 },
        },
      ],
    });
  }

  getVariant(experimentId: string): Variant | null {
    // Check if already assigned
    const assignment = this.assignments.get(experimentId);
    if (assignment) {
      const experiment = this.experiments.get(experimentId);
      return experiment?.variants.find((v) => v.id === assignment.variantId) || null;
    }

    // Get experiment
    const experiment = this.experiments.get(experimentId);
    if (!experiment) {
      console.warn(`Experiment ${experimentId} not found`);
      return null;
    }

    // Check if experiment is active
    if (!this.isExperimentActive(experiment)) {
      return null;
    }

    // Check if user qualifies
    if (!this.userQualifiesForExperiment(experiment)) {
      return null;
    }

    // Check allocation
    if (!this.isUserInAllocation(experiment)) {
      return null;
    }

    // Assign variant
    const variant = this.assignVariant(experiment);
    if (variant) {
      // Track assignment
      analytics.trackEvent('AB Test Assignment' as any, {
        experimentId: experiment.id,
        experimentName: experiment.name,
        variantId: variant.id,
        variantName: variant.name,
      });
    }

    return variant;
  }

  private isExperimentActive(experiment: Experiment): boolean {
    const now = new Date();

    if (experiment.startDate) {
      const start = new Date(experiment.startDate);
      if (now < start) return false;
    }

    if (experiment.endDate) {
      const end = new Date(experiment.endDate);
      if (now > end) return false;
    }

    return true;
  }

  private userQualifiesForExperiment(experiment: Experiment): boolean {
    if (!experiment.targetAudience) return true;

    const audience = experiment.targetAudience;

    if (audience.isPepperPlus !== undefined) {
      if (this.userProperties.isPepperPlus !== audience.isPepperPlus) {
        return false;
      }
    }

    if (audience.minAge !== undefined || audience.maxAge !== undefined) {
      const userAge = this.userProperties.age;
      if (!userAge) return false;

      if (audience.minAge && userAge < audience.minAge) return false;
      if (audience.maxAge && userAge > audience.maxAge) return false;
    }

    if (audience.datingTypes?.length) {
      if (!audience.datingTypes.includes(this.userProperties.datingType)) {
        return false;
      }
    }

    return true;
  }

  private isUserInAllocation(experiment: Experiment): boolean {
    if (!this.userId) return false;

    // Use consistent hashing to determine allocation
    const hash = this.hashString(this.userId + experiment.id);
    const bucket = hash % 100;

    return bucket < experiment.allocation;
  }

  private assignVariant(experiment: Experiment): Variant | null {
    if (!this.userId) return null;

    // Calculate total weight
    const totalWeight = experiment.variants.reduce((sum, v) => sum + v.weight, 0);

    // Use consistent hashing for variant assignment
    const hash = this.hashString(this.userId + experiment.id + 'variant');
    const random = (hash % totalWeight) + 1;

    // Select variant based on weight
    let accumulator = 0;
    for (const variant of experiment.variants) {
      accumulator += variant.weight;
      if (random <= accumulator) {
        // Save assignment
        const assignment: ExperimentAssignment = {
          experimentId: experiment.id,
          variantId: variant.id,
          assignedAt: new Date().toISOString(),
        };

        this.assignments.set(experiment.id, assignment);
        this.saveAssignments();

        return variant;
      }
    }

    return null;
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  // Helper methods for common experiments
  isFeatureEnabled(featureFlag: string): boolean {
    const variant = this.getVariant(featureFlag);
    return variant?.config.enabled === true;
  }

  getFeatureConfig<T = any>(experimentId: string): T | null {
    const variant = this.getVariant(experimentId);
    return (variant?.config as T) || null;
  }

  trackConversion(experimentId: string, conversionType: string, value?: number): void {
    const assignment = this.assignments.get(experimentId);
    if (!assignment) return;

    analytics.trackEvent('AB Test Conversion' as any, {
      experimentId,
      variantId: assignment.variantId,
      conversionType,
      value,
    });
  }

  reset(): void {
    this.assignments.clear();
    this.userId = null;
    this.userProperties = {};
    AsyncStorage.removeItem(this.storageKey);
  }
}

export const abTesting = new ABTestingService();
